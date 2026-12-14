//! Terminal-facing types of the loop: cursor shape, loop statistics and the draw probe.
//!
//! The runtime stays pure; these describe what [`run_with`](crate::run_with) does to the real
//! terminal, and what it measured.

use std::cell::Cell;
use std::io::Write;
use std::sync::Arc;
use std::time::Duration;

/// A hardware cursor shape ([`RenderCx::set_cursor_shape`](crate::layout::RenderCx::set_cursor_shape)).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum CursorShape {
    /// A full cell block.
    Block,
    /// A thin vertical bar (insert mode).
    Bar,
    /// An underline.
    Underline,
}

impl CursorShape {
    /// The DECSCUSR sequence for this shape (`CSI n SP q`).
    ///
    /// ```
    /// use cascivo_tui::term::CursorShape;
    ///
    /// assert_eq!(CursorShape::Bar.sequence(true), "\x1b[5 q");
    /// assert_eq!(CursorShape::Block.sequence(false), "\x1b[2 q");
    /// ```
    pub fn sequence(self, blink: bool) -> &'static str {
        match (self, blink) {
            (Self::Block, true) => "\x1b[1 q",
            (Self::Block, false) => "\x1b[2 q",
            (Self::Underline, true) => "\x1b[3 q",
            (Self::Underline, false) => "\x1b[4 q",
            (Self::Bar, true) => "\x1b[5 q",
            (Self::Bar, false) => "\x1b[6 q",
        }
    }
}

/// The user's own cursor shape (DECSCUSR 0), written on exit and before a suspend.
pub const CURSOR_SHAPE_RESET: &str = "\x1b[0 q";

/// Writes the DECSCUSR sequence for `shape` to `w` and flushes, for a loop that owns its
/// terminal (the [`Runtime`](crate::Runtime) does this after each draw from what widgets asked
/// via [`RenderCx::set_cursor_shape`](crate::layout::RenderCx::set_cursor_shape)).
///
/// ```
/// use cascivo_tui::term::{CursorShape, reset_cursor_shape, set_cursor_shape};
///
/// let mut out = Vec::new();
/// set_cursor_shape(&mut out, CursorShape::Bar, false).unwrap();
/// reset_cursor_shape(&mut out).unwrap();
/// assert_eq!(out, b"\x1b[6 q\x1b[0 q");
/// ```
///
/// # Errors
/// Write failures of `w`.
pub fn set_cursor_shape(
    w: &mut impl std::io::Write,
    shape: CursorShape,
    blink: bool,
) -> std::io::Result<()> {
    w.write_all(shape.sequence(blink).as_bytes())?;
    w.flush()
}

/// Restores the user's own cursor shape ([`CURSOR_SHAPE_RESET`]) and flushes; call it on exit
/// and before handing the terminal to a child.
///
/// # Errors
/// Write failures of `w`.
pub fn reset_cursor_shape(w: &mut impl std::io::Write) -> std::io::Result<()> {
    w.write_all(CURSOR_SHAPE_RESET.as_bytes())?;
    w.flush()
}

/// Where widgets leave their cursor requests during one render.
#[derive(Debug, Default)]
pub(crate) struct Caret {
    pub(crate) pos: Cell<Option<(u16, u16)>>,
    pub(crate) shape: Cell<Option<(CursorShape, bool)>>,
}

/// What [`Runtime::stats`](crate::Runtime::stats) measured. Times are wall-clock (unlike the
/// runtime's injected clock), so they vary between runs; assert on counts in tests.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct LoopStats {
    /// Frames drawn by [`Runtime::draw`](crate::Runtime::draw).
    pub draws: u64,
    /// Duration of the last draw (view, layout, render).
    pub last_draw: Duration,
    /// Longest draw so far.
    pub max_draw: Duration,
    /// Sum of all draws (divide by `draws` for the mean).
    pub total_draw: Duration,
    /// Loop wake-ups: a batch of incoming events, messages or task results, or a timeout.
    pub wakes: u64,
    /// Terminal events fed through [`Runtime::step`](crate::Runtime::step).
    pub events: u64,
    /// From the first event after a draw to the end of the next draw.
    pub last_latency: Option<Duration>,
    /// Longest input-to-draw latency so far.
    pub max_latency: Duration,
}

/// The phase reported to a [`DrawHook`].
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DrawPhase {
    /// [`Runtime::draw`](crate::Runtime::draw) is about to build the view.
    Begin,
    /// The draw finished, after this long.
    End(Duration),
}

/// A probe called around every [`Runtime::draw`](crate::Runtime::draw)
/// ([`RunOptions::draw_hook`](crate::RunOptions::draw_hook),
/// [`Runtime::set_draw_hook`](crate::Runtime::set_draw_hook)).
///
/// ```
/// use cascivo_tui::term::{DrawHook, DrawPhase};
///
/// let hook = DrawHook::new(|p| if let DrawPhase::End(d) = p { let _ = d; });
/// hook.call(DrawPhase::Begin);
/// ```
#[derive(Clone)]
pub struct DrawHook(Arc<dyn Fn(DrawPhase) + Send + Sync>);

impl DrawHook {
    /// A hook from any closure.
    pub fn new(f: impl Fn(DrawPhase) + Send + Sync + 'static) -> Self {
        Self(Arc::new(f))
    }

    /// Calls the hook.
    pub fn call(&self, phase: DrawPhase) {
        (self.0)(phase);
    }
}

impl std::fmt::Debug for DrawHook {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("DrawHook(..)")
    }
}

/// What one flushed frame cost ([`FrameHook`]). Wall-clock times.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[non_exhaustive]
pub struct FrameStats {
    /// The draw (view, layout, render into the buffer), without the terminal write.
    pub render: Duration,
    /// The terminal write: diff, cursor, sync markers and flush.
    pub flush: Duration,
    /// From the first input after the previous frame to this flush; `None` when no input
    /// started the frame (a tick, a message).
    pub latency: Option<Duration>,
}

/// A probe called after every frame is flushed ([`RunOptions::frame_hook`](crate::RunOptions::frame_hook)).
///
/// ```
/// use cascivo_tui::term::{FrameHook, FrameStats};
///
/// let hook = FrameHook::new(|s: FrameStats| {
///     if let Some(l) = s.latency {
///         let _ = l;
///     }
/// });
/// let _ = hook.clone();
/// ```
#[derive(Clone)]
pub struct FrameHook(Arc<dyn Fn(FrameStats) + Send + Sync>);

impl FrameHook {
    /// A hook from any closure.
    pub fn new(f: impl Fn(FrameStats) + Send + Sync + 'static) -> Self {
        Self(Arc::new(f))
    }

    /// Calls the hook.
    pub fn call(&self, stats: FrameStats) {
        (self.0)(stats);
    }
}

impl std::fmt::Debug for FrameHook {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("FrameHook(..)")
    }
}

/// Redacts the panic text printed after the terminal is restored
/// ([`RunOptions::panic_hook`](crate::RunOptions::panic_hook)).
pub type PanicFilter = fn(&str) -> String;

/// The text the default hook would print: `thread '<name>' panicked at <location>:\n<message>`.
pub(crate) fn panic_text(info: &std::panic::PanicHookInfo<'_>) -> String {
    let payload = info.payload();
    let msg = payload
        .downcast_ref::<&str>()
        .map(|s| (*s).to_owned())
        .or_else(|| payload.downcast_ref::<String>().cloned())
        .unwrap_or_else(|| "Box<dyn Any>".to_owned());
    let thread = std::thread::current();
    let name = thread.name().unwrap_or("<unnamed>");
    match info.location() {
        Some(l) => format!("thread '{name}' panicked at {l}:\n{msg}"),
        None => format!("thread '{name}' panicked:\n{msg}"),
    }
}

/// How long the next frame must wait so frames are at least `min_frame` apart; `None` draws
/// now. `last` is when the previous frame was drawn.
///
/// ```
/// use std::time::Duration;
/// use cascivo_tui::term::frame_wait;
///
/// let ms = Duration::from_millis;
/// assert_eq!(frame_wait(Some(ms(100)), ms(110), Some(ms(16))), Some(ms(6)));
/// assert_eq!(frame_wait(Some(ms(100)), ms(130), Some(ms(16))), None);
/// assert_eq!(frame_wait(None, ms(0), Some(ms(16))), None);
/// ```
pub fn frame_wait(
    last: Option<Duration>,
    now: Duration,
    min_frame: Option<Duration>,
) -> Option<Duration> {
    let due = last? + min_frame?;
    (due > now).then(|| due - now)
}

/// The loop's writer: queues every byte, so a frame (sync markers, cell diff, cursor) reaches
/// the terminal in one `write` instead of one per `Stdout` line buffer. While its
/// [`FrameHold`] is on, `flush` only queues (ratatui flushes inside `draw`); the first flush
/// after the hold ends writes everything. Outside a hold `flush` writes through, so mode
/// switches, emitted bytes, suspend and restore are never delayed.
pub(crate) struct FrameWriter<W: Write> {
    inner: W,
    buf: Vec<u8>,
    hold: FrameHold,
}

/// Switches a [`FrameWriter`]'s hold from outside (ratatui's backend hides its writer).
#[derive(Clone, Default)]
pub(crate) struct FrameHold(std::rc::Rc<Cell<bool>>);

impl FrameHold {
    /// `true` defers flushes; `false` lets the next flush write.
    pub(crate) fn set(&self, on: bool) {
        self.0.set(on);
    }
}

impl<W: Write> FrameWriter<W> {
    pub(crate) fn new(inner: W, hold: &FrameHold) -> Self {
        Self {
            inner,
            buf: Vec::with_capacity(64 * 1024),
            hold: hold.clone(),
        }
    }
}

impl<W: Write> Write for FrameWriter<W> {
    fn write(&mut self, bytes: &[u8]) -> std::io::Result<usize> {
        self.buf.extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> std::io::Result<()> {
        if self.hold.0.get() {
            return Ok(());
        }
        if !self.buf.is_empty() {
            // Cleared on error too: a half-written frame is not worth repeating.
            let res = self.inner.write_all(&self.buf);
            self.buf.clear();
            res?;
        }
        self.inner.flush()
    }
}

impl<W: Write> Drop for FrameWriter<W> {
    fn drop(&mut self) {
        self.hold.set(false);
        let _ = self.flush();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shapes_cover_all_decscusr_codes() {
        let all = [CursorShape::Block, CursorShape::Underline, CursorShape::Bar];
        let codes: Vec<&str> = all
            .iter()
            .flat_map(|s| [s.sequence(true), s.sequence(false)])
            .collect();
        assert_eq!(
            codes,
            [
                "\x1b[1 q", "\x1b[2 q", "\x1b[3 q", "\x1b[4 q", "\x1b[5 q", "\x1b[6 q"
            ]
        );
    }

    #[test]
    fn frame_wait_without_min_frame_draws_now() {
        let ms = Duration::from_millis;
        assert_eq!(frame_wait(Some(ms(5)), ms(6), None), None);
        assert_eq!(frame_wait(Some(ms(5)), ms(21), Some(ms(16))), None);
        assert_eq!(frame_wait(Some(ms(5)), ms(5), Some(ms(16))), Some(ms(16)));
    }

    /// Counts `write` calls and keeps the bytes.
    #[derive(Default)]
    struct Sink {
        writes: usize,
        bytes: Vec<u8>,
    }

    impl Write for &mut Sink {
        fn write(&mut self, b: &[u8]) -> std::io::Result<usize> {
            self.writes += 1;
            self.bytes.extend_from_slice(b);
            Ok(b.len())
        }
        fn flush(&mut self) -> std::io::Result<()> {
            Ok(())
        }
    }

    #[test]
    fn frame_writer_holds_flushes_until_commit() {
        let mut sink = Sink::default();
        let hold = FrameHold::default();
        let mut w = FrameWriter::new(&mut sink, &hold);
        hold.set(true);
        for _ in 0..100 {
            w.write_all(b"abc").unwrap();
            w.flush().unwrap();
        }
        hold.set(false);
        w.flush().unwrap();
        drop(w);
        assert_eq!(sink.writes, 1);
        assert_eq!(sink.bytes.len(), 300);
    }

    #[test]
    fn frame_writer_flushes_through_outside_a_hold() {
        let mut sink = Sink::default();
        let hold = FrameHold::default();
        let mut w = FrameWriter::new(&mut sink, &hold);
        w.write_all(b"mode").unwrap();
        w.flush().unwrap();
        w.write_all(b"left").unwrap();
        hold.set(true);
        drop(w);
        // Dropping writes what is left (terminal restore after an error mid-frame).
        assert_eq!(sink.writes, 2);
        assert_eq!(sink.bytes, b"modeleft");
    }
}
