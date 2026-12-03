//! Headless PNG screenshots: Blitz lays the document out and paints it on the CPU
//! (`blitz-paint` → `anyrender_vello_cpu`). No window, no GPU, no browser.

use anyrender::ImageRenderer;
use anyrender_vello_cpu::VelloCpuImageRenderer;
use blitz_traits::shell::Viewport;

use crate::{Error, InteractiveDocument, Options, enable_prefs};

/// vello_cpu addresses pixels with `u16`.
const MAX_SIDE: u64 = u16::MAX as u64;

/// How to take a screenshot.
#[derive(Clone, Debug, PartialEq)]
pub struct ShotOptions {
    /// Viewport width in CSS pixels.
    pub width: u32,
    /// Viewport height in CSS pixels. With [`full_page`](Self::full_page) it is the minimum height.
    pub height: u32,
    /// Render the whole scroll height instead of one viewport.
    pub full_page: bool,
    /// Device pixel ratio: the PNG is `width * scale` by `height * scale` pixels.
    pub scale: f32,
}

impl Default for ShotOptions {
    fn default() -> Self {
        Self {
            width: 1280,
            height: 800,
            full_page: false,
            scale: 1.0,
        }
    }
}

fn px(css: f64, scale: f32) -> u32 {
    (css * f64::from(scale)).round() as u32
}

fn fail(msg: impl Into<String>) -> Error {
    Error::Screenshot(msg.into())
}

impl InteractiveDocument {
    /// Render the document to PNG bytes on the CPU.
    ///
    /// The document's colour scheme and theme come from the [`Options`] it was built with; the
    /// viewport is replaced by `opts`. Output is deterministic for a given machine and font set.
    /// Text uses the system fonts (the `system-fonts` feature), so glyph shapes, and with them
    /// the bytes, differ between machines with different fonts installed.
    pub fn screenshot(&mut self, opts: &ShotOptions) -> Result<Vec<u8>, Error> {
        if opts.width == 0 || opts.height == 0 {
            return Err(fail("width and height must be at least 1"));
        }
        if !(opts.scale.is_finite() && opts.scale > 0.0) {
            return Err(fail("scale must be a positive number"));
        }

        let scheme = self.viewport().color_scheme;
        let set = |doc: &mut Self, height_css: u32| {
            doc.set_viewport(Viewport::new(
                px(f64::from(opts.width), opts.scale),
                px(f64::from(height_css), opts.scale),
                opts.scale,
                scheme,
            ));
            doc.resolve(0.0);
        };

        let mut height_css = opts.height;
        set(self, height_css);
        if opts.full_page {
            // Lay out again at the full height so `vh` and fill-the-viewport rules see the page
            // size a browser's full-page capture would.
            let full = self.root_element().final_layout().size.height.ceil() as u32;
            if full > height_css {
                height_css = full;
                set(self, height_css);
            }
        }

        let (w, h) = (
            px(f64::from(opts.width), opts.scale),
            px(f64::from(height_css), opts.scale),
        );
        if u64::from(w) > MAX_SIDE || u64::from(h) > MAX_SIDE {
            return Err(fail(format!(
                "{w}x{h} pixels is over the {MAX_SIDE} pixel limit; lower scale or height"
            )));
        }

        let mut renderer = VelloCpuImageRenderer::new(w, h);
        let mut rgba = Vec::new();
        renderer.render_to_vec(
            |scene| {
                blitz_paint::paint_scene(scene, self, f64::from(opts.scale), w, h, 0, 0);
            },
            &mut rgba,
        );
        encode_png(&rgba, w, h)
    }
}

/// Build a document from `.cv` text and screenshot it. See [`InteractiveDocument::screenshot`].
pub fn screenshot_cv(src: &str, opts: &Options, shot: &ShotOptions) -> Result<Vec<u8>, Error> {
    enable_prefs();
    crate::App::from_cv(src, opts.clone())
        .build()?
        .screenshot(shot)
}

fn encode_png(rgba: &[u8], w: u32, h: u32) -> Result<Vec<u8>, Error> {
    let mut out = Vec::new();
    let mut enc = png::Encoder::new(&mut out, w, h);
    enc.set_color(png::ColorType::Rgba);
    enc.set_depth(png::BitDepth::Eight);
    let mut writer = enc.write_header().map_err(|e| fail(e.to_string()))?;
    writer
        .write_image_data(rgba)
        .map_err(|e| fail(e.to_string()))?;
    writer.finish().map_err(|e| fail(e.to_string()))?;
    Ok(out)
}
