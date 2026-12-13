---
'cascivo-tui': minor
---

Loop driver options from #370, all opt-in: `RunOptions::pass_ctrl_c` (and `set_pass_ctrl_c` on `Driver` / `Runtime`) lets the app see `ctrl+c` first; `RunOptions::fixed_viewport` sizes the viewport from resize events instead of querying the terminal each frame; `RunOptions::frame_hook` (`FrameHook`, `FrameStats`) reports render, flush and input-to-flush latency per frame, also via `frame_done`; `Cmd::suspend_map` / `Cmd::SuspendMap` hand the terminal over and deliver the result as a message (`take_handovers`, `Handover`); `inbox()` + `run_with_inbox` / `driver::run_with_inbox` make the waker before the loop; `ClickCounter::count_at` takes an `Instant`.
