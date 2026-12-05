//! Headless screenshots: PNG shape, token colours, determinism.
#![cfg(feature = "screenshot")]

use cascivo_blitz::{App, ColorScheme, Error, Options, ShotOptions, screenshot_cv};

const SRC: &str = "h1 \"Hello\"\nbutton \"Go\" primary\n";

fn decode(bytes: &[u8]) -> (png::OutputInfo, Vec<u8>) {
    let mut reader = png::Decoder::new(std::io::Cursor::new(bytes))
        .read_info()
        .expect("valid PNG");
    let mut buf = vec![0; reader.output_buffer_size().expect("size")];
    let info = reader.next_frame(&mut buf).expect("frame");
    (info, buf)
}

/// Linear sRGB-gamma value of an achromatic oklch lightness (chroma 0).
fn grey_srgb(l: f64) -> f64 {
    let y = l.powi(3);
    let v = if y <= 0.003_130_8 {
        12.92 * y
    } else {
        1.055 * y.powf(1.0 / 2.4) - 0.055
    };
    v * 255.0
}

#[test]
fn png_dimensions_follow_width_height_and_scale() {
    for scale in [1.0_f32, 2.0] {
        let shot = ShotOptions {
            width: 320,
            height: 200,
            scale,
            ..ShotOptions::default()
        };
        let png = screenshot_cv(SRC, &Options::default(), &shot).unwrap();
        let (info, _) = decode(&png);
        assert_eq!(
            (info.width, info.height),
            ((320.0 * scale) as u32, (200.0 * scale) as u32)
        );
    }
}

#[test]
fn full_page_is_at_least_the_viewport_and_grows_with_content() {
    let long = "h1 \"Top\"\n".to_string() + &"p \"line\"\n".repeat(120);
    let shot = ShotOptions {
        width: 400,
        height: 200,
        full_page: true,
        ..ShotOptions::default()
    };
    let (info, _) = decode(&screenshot_cv(&long, &Options::default(), &shot).unwrap());
    assert!(
        info.height > 200,
        "full page should be taller than the viewport"
    );
    let (short, _) = decode(&screenshot_cv(SRC, &Options::default(), &shot).unwrap());
    assert_eq!(short.height, 200);
}

#[test]
fn primary_button_pixel_has_the_token_colour() {
    for (opts, expect) in [
        (Options::default(), 0.205),
        (
            Options {
                theme: Some("dark".into()),
                color_scheme: ColorScheme::Dark,
                ..Options::default()
            },
            0.922,
        ),
    ] {
        let scale = 2.0_f32;
        let shot = ShotOptions {
            width: 480,
            height: 240,
            scale,
            ..ShotOptions::default()
        };
        let mut doc = App::from_cv(SRC, opts).build().unwrap();
        let png = doc.screenshot(&shot).unwrap();
        let (info, px) = decode(&png);

        let id = doc.query_selector("button").unwrap().unwrap();
        let node = doc.get_node(id).unwrap();
        let at = node.absolute_position(0.0, 0.0);
        let size = node.final_layout().size;
        // A point inside the left padding, clear of the label and the rounded corners.
        let x = ((at.x + 6.0) * scale) as usize;
        let y = ((at.y + size.height / 2.0) * scale) as usize;
        let i = (y * info.width as usize + x) * 4;
        let want = grey_srgb(expect);
        for c in &px[i..i + 3] {
            assert!(
                (f64::from(*c) - want).abs() <= 6.0,
                "channel {c} vs {want:.1} for L={expect}"
            );
        }
        assert_eq!(px[i + 3], 255);
    }
}

#[test]
fn two_renders_are_byte_identical() {
    let shot = ShotOptions {
        width: 360,
        height: 200,
        ..ShotOptions::default()
    };
    let a = screenshot_cv(SRC, &Options::default(), &shot).unwrap();
    let b = screenshot_cv(SRC, &Options::default(), &shot).unwrap();
    assert_eq!(a, b);
}

#[test]
fn bad_sizes_are_errors() {
    let o = Options::default();
    for shot in [
        ShotOptions {
            width: 0,
            ..ShotOptions::default()
        },
        ShotOptions {
            scale: 0.0,
            ..ShotOptions::default()
        },
        ShotOptions {
            width: 70_000,
            ..ShotOptions::default()
        },
    ] {
        assert!(matches!(
            screenshot_cv(SRC, &o, &shot),
            Err(Error::Screenshot(_))
        ));
    }
}
