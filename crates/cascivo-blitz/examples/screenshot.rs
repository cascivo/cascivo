//! Render a `.cv` file (or a built-in sample) to `out.png` with no window.
//!
//! `cargo run -p cascivo-blitz --example screenshot [file.cv] [out.png]`

use cascivo_blitz::{Options, ShotOptions, screenshot_cv};

const SAMPLE: &str = "h1 \"Hello, Blitz\"\nbutton \"Go\" primary\n";

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut args = std::env::args().skip(1);
    let src = match args.next() {
        Some(path) => std::fs::read_to_string(path)?,
        None => SAMPLE.to_string(),
    };
    let out = args.next().unwrap_or_else(|| "out.png".into());
    let shot = ShotOptions {
        full_page: true,
        ..ShotOptions::default()
    };
    std::fs::write(&out, screenshot_cv(&src, &Options::default(), &shot)?)?;
    println!("wrote {out}");
    Ok(())
}
