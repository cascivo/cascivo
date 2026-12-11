//! The headless event-loop driver (issue #352, item 8): waker, pump, coalesced draws.
use cascivo_tui::prelude::*;
use ratatui::crossterm::event::Event;

#[derive(Clone, Debug, PartialEq)]
enum Msg {
    Add(u32),
    /// Schedules a task, an immediate tick and a later waker round trip.
    Go,
    Done,
    Tick,
    Quit,
}

#[derive(Default)]
struct Demo {
    order: Vec<&'static str>,
    waker: Option<Waker<Msg>>,
    seen: Vec<Msg>,
    total: u32,
}

impl App for Demo {
    type Msg = Msg;
    fn connect(&mut self, waker: Waker<Msg>) {
        self.order.push("connect");
        self.waker = Some(waker);
    }
    fn init(&mut self) -> Cmd<Msg> {
        self.order.push("init");
        // Only possible because connect ran first.
        if let Some(w) = &self.waker {
            w.send(Msg::Add(100));
        }
        Cmd::None
    }
    fn update(&mut self, m: Msg) -> Cmd<Msg> {
        self.seen.push(m.clone());
        match m {
            Msg::Add(n) => {
                self.total += n;
                Cmd::None
            }
            Msg::Go => Cmd::batch([Cmd::task(|| Msg::Done), Cmd::tick(0, Msg::Tick)]),
            Msg::Quit => Cmd::Quit,
            Msg::Done | Msg::Tick => Cmd::None,
        }
    }
    fn view(&self) -> Node<Msg> {
        col("", [text(format!("total {}", self.total)).into()])
    }
    fn keys(&self) -> Keymap<Msg> {
        Keymap::new().bind("a", "add", Msg::Add(1))
    }
}

fn key(c: &str) -> Event {
    Event::Key(Chord::parse(c).unwrap().to_key_event())
}

#[test]
fn connect_runs_before_init_and_init_can_use_the_waker() {
    let mut t = TestApp::new(Demo::default(), 20, 3);
    assert_eq!(t.app().order, ["connect", "init"]);
    // The message init sent is queued, not applied, until the first pump.
    assert_eq!(t.app().total, 0);
    t.pump();
    assert_eq!(t.app().total, 100);
}

#[test]
fn waker_messages_wait_for_the_pump() {
    let mut t = TestApp::new(Demo::default(), 20, 3);
    t.pump();
    let w = t.waker();
    assert!(w.send(Msg::Add(5)));
    assert!(w.send(Msg::Add(7)));
    assert_eq!(t.app().total, 100, "queued, not applied");
    let before = t.draws();
    t.pump();
    assert_eq!(t.app().total, 112);
    assert_eq!(t.draws(), before + 1, "two messages, one draw");
    assert_eq!(t.render().unwrap(), "total 112");
}

#[test]
fn messages_from_another_thread_are_applied_on_pump() {
    let mut t = TestApp::new(Demo::default(), 20, 3);
    t.pump();
    let w = t.waker();
    std::thread::spawn(move || {
        for n in 1..=3 {
            assert!(w.send(Msg::Add(n)));
        }
    })
    .join()
    .unwrap();
    t.pump();
    assert_eq!(t.app().total, 106);
}

#[test]
fn many_events_cost_one_draw() {
    let mut t = TestApp::new(Demo::default(), 20, 3);
    t.pump();
    let before = t.draws();
    t.events((0..5).map(|_| key("a")));
    assert_eq!(t.app().total, 105);
    assert_eq!(t.draws(), before + 1);
    // The per-event helpers draw once each, by contrast.
    t.press("a").press("a");
    assert_eq!(t.draws(), before + 3);
}

#[test]
fn events_mix_terminal_input_and_waker_messages_in_arrival_order() {
    let mut t = TestApp::new(Demo::default(), 20, 3);
    t.pump();
    t.waker().send(Msg::Add(10));
    t.events([key("a"), Event::Resize(30, 4)]);
    assert_eq!(
        t.app().seen.last_chunk::<2>(),
        Some(&[Msg::Add(10), Msg::Add(1)])
    );
    assert_eq!(t.runtime().size(), (30, 4));
}

#[test]
fn tasks_waker_and_ticks_are_coalesced_into_one_draw() {
    let mut t = TestApp::new(Demo::default(), 20, 3);
    t.pump();
    let before = t.draws();
    let w = t.waker();
    w.send(Msg::Go);
    w.send(Msg::Add(1));
    t.pump();
    // Go, then Add (waker queue), the due tick, then the task's result.
    let tail: Vec<_> = t.app().seen.iter().rev().take(4).rev().cloned().collect();
    assert_eq!(tail, [Msg::Go, Msg::Add(1), Msg::Tick, Msg::Done]);
    assert_eq!(t.draws(), before + 1);
}

#[test]
fn send_is_waker_plus_pump_and_pump_without_work_does_not_draw() {
    let mut t = TestApp::new(Demo::default(), 20, 3);
    t.pump();
    let d = t.draws();
    t.send(Msg::Add(2));
    assert_eq!(t.app().total, 102);
    assert_eq!(t.draws(), d + 1);
    t.pump().pump();
    assert_eq!(t.draws(), d + 1, "nothing queued, nothing drawn");
}

#[test]
fn inspection_does_not_count_as_a_loop_draw() {
    let mut t = TestApp::new(Demo::default(), 20, 3);
    assert_eq!(t.draws(), 1, "the initial draw");
    let _ = t.render();
    let _ = t.cell(0, 0);
    assert_eq!(t.draws(), 1);
    t.press("a");
    assert_eq!(t.draws(), 2);
}

#[test]
fn a_quit_through_the_queue_ends_the_run_without_a_draw() {
    let mut t = TestApp::new(Demo::default(), 20, 3);
    t.pump();
    let d = t.draws();
    t.send(Msg::Quit);
    assert!(t.is_quit());
    assert_eq!(t.draws(), d);
}
