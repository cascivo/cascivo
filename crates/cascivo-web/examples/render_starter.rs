//! Renders the bundled starter site in memory and lists the files it would write.
//!
//! Run: `cargo run -p cascivo-web --example render_starter`

use std::path::Path;

use cascivo_web::Site;

fn main() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("starter");
    let site = Site::load(&root).unwrap_or_else(|e| panic!("{e}"));
    let out = site.render().unwrap_or_else(|e| panic!("{e}"));
    for (path, bytes) in &out.files {
        println!("{path} ({} bytes)", bytes.len());
    }
}
