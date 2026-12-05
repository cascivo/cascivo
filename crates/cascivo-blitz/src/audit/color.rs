//! Port of `packages/design/src/shared/color.ts`: linear sRGB, OKLab/OKLCH, WCAG contrast.

/// Linear sRGB, each channel in [0, 1].
pub(crate) type Rgb = [f64; 3];
/// 8-bit gamma-encoded sRGB.
pub(crate) type Rgb8 = [u8; 3];

#[derive(Clone, Copy, Debug)]
pub(crate) struct Oklch {
    pub l: f64,
    pub c: f64,
    pub h: f64,
}

fn oklab_to_linear(l: f64, a: f64, b: f64) -> Rgb {
    let l_ = l + 0.396_337_777_4 * a + 0.215_803_757_3 * b;
    let m_ = l - 0.105_561_345_8 * a - 0.063_854_172_8 * b;
    let s_ = l - 0.089_484_177_5 * a - 1.291_485_548 * b;
    let (l, m, s) = (l_ * l_ * l_, m_ * m_ * m_, s_ * s_ * s_);
    [
        4.076_741_662_1 * l - 3.307_711_591_3 * m + 0.230_969_929_2 * s,
        -1.268_438_004_6 * l + 2.609_757_401_1 * m - 0.341_319_396_5 * s,
        -0.004_196_086_3 * l - 0.703_418_614_7 * m + 1.707_614_701 * s,
    ]
}

pub(crate) fn linear_to_oklab(rgb: Rgb) -> [f64; 3] {
    let [r, g, b] = rgb;
    let l = (0.412_221_470_8 * r + 0.536_332_536_3 * g + 0.051_445_992_9 * b).cbrt();
    let m = (0.211_903_498_2 * r + 0.680_699_545_1 * g + 0.107_396_956_6 * b).cbrt();
    let s = (0.088_302_461_9 * r + 0.281_718_837_6 * g + 0.629_978_700_5 * b).cbrt();
    [
        0.210_454_255_3 * l + 0.793_617_785 * m - 0.004_072_046_8 * s,
        1.977_998_495_1 * l - 2.428_592_205 * m + 0.450_593_709_9 * s,
        0.025_904_037_1 * l + 0.782_771_766_2 * m - 0.808_675_766 * s,
    ]
}

pub(crate) fn oklch_to_linear(l: f64, c: f64, h: f64) -> Rgb {
    let h = h.to_radians();
    oklab_to_linear(l, c * h.cos(), c * h.sin())
}

pub(crate) fn linear_to_oklch(rgb: Rgb) -> Oklch {
    let [l, a, b] = linear_to_oklab(rgb);
    let c = a.hypot(b);
    if c < 1e-4 {
        return Oklch { l, c: 0.0, h: 0.0 };
    }
    let h = b.atan2(a).to_degrees();
    Oklch {
        l,
        c,
        h: if h < 0.0 { h + 360.0 } else { h },
    }
}

pub(crate) fn oklab_distance(a: Rgb, b: Rgb) -> f64 {
    let [l1, a1, b1] = linear_to_oklab(a);
    let [l2, a2, b2] = linear_to_oklab(b);
    ((l1 - l2).powi(2) + (a1 - a2).powi(2) + (b1 - b2).powi(2)).sqrt()
}

fn to_linear(v: f64) -> f64 {
    if v <= 0.04045 {
        v / 12.92
    } else {
        ((v + 0.055) / 1.055).powf(2.4)
    }
}

fn to_gamma(v: f64) -> f64 {
    if v <= 0.003_130_8 {
        v * 12.92
    } else {
        1.055 * v.powf(1.0 / 2.4) - 0.055
    }
}

fn clamp01(v: f64) -> f64 {
    v.clamp(0.0, 1.0)
}

pub(crate) fn srgb8_to_linear(c: Rgb8) -> Rgb {
    c.map(|v| to_linear(f64::from(v) / 255.0))
}

pub(crate) fn rgb_to_hex(rgb: Rgb) -> String {
    let mut out = String::from("#");
    for v in rgb {
        out.push_str(&format!(
            "{:02x}",
            (to_gamma(clamp01(v)) * 255.0).round() as u8
        ));
    }
    out
}

pub(crate) fn hex8(c: Rgb8) -> String {
    rgb_to_hex(srgb8_to_linear(c))
}

fn relative_luminance(rgb: Rgb) -> f64 {
    0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
}

pub(crate) fn contrast_ratio(a: Rgb, b: Rgb) -> f64 {
    let (l1, l2) = (relative_luminance(a), relative_luminance(b));
    (l1.max(l2) + 0.05) / (l1.min(l2) + 0.05)
}

fn in_gamut(rgb: Rgb) -> bool {
    rgb.iter().all(|v| *v >= -1e-4 && *v <= 1.0 + 1e-4)
}

fn fit_gamut(color: Oklch) -> Oklch {
    let l = clamp01(color.l);
    let mut c = color.c.max(0.0);
    while c > 0.0 && !in_gamut(oklch_to_linear(l, c, color.h)) {
        c = (c - 0.005).max(0.0);
    }
    Oklch { l, c, h: color.h }
}

pub(crate) fn oklch_to_display(color: Oklch) -> Rgb {
    let Oklch { l, c, h } = fit_gamut(color);
    oklch_to_linear(l, c, h).map(clamp01)
}

/// Move `fg`'s lightness away from `bg` until the pair reaches `min` (see color.ts).
pub(crate) fn ensure_contrast(fg: Oklch, bg: Rgb, min: f64) -> Oklch {
    let ratio = |c: Oklch| contrast_ratio(oklch_to_display(c), bg);
    let mut best = fit_gamut(fg);
    if ratio(best) >= min {
        return best;
    }
    let step = if contrast_ratio([0.0; 3], bg) >= contrast_ratio([1.0; 3], bg) {
        -0.005
    } else {
        0.005
    };
    let mut l = best.l + step;
    while (0.0..=1.0).contains(&l) {
        let next = fit_gamut(Oklch {
            l,
            c: fg.c,
            h: fg.h,
        });
        if ratio(next) > ratio(best) {
            best = next;
        }
        if ratio(best) >= min {
            return best;
        }
        l += step;
    }
    let pole = fit_gamut(Oklch {
        l: if step < 0.0 { 0.0 } else { 1.0 },
        c: 0.0,
        h: fg.h,
    });
    if ratio(pole) > ratio(best) {
        pole
    } else {
        best
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn black_on_white_is_21() {
        let r = contrast_ratio([0.0; 3], [1.0; 3]);
        assert!((r - 21.0).abs() < 1e-9);
    }

    #[test]
    fn hex_round_trips() {
        assert_eq!(hex8([0xaa, 0x12, 0xff]), "#aa12ff");
    }

    #[test]
    fn ensure_contrast_reaches_aa() {
        let fg = linear_to_oklch(srgb8_to_linear([0xaa, 0xaa, 0xaa]));
        let out = ensure_contrast(fg, [1.0; 3], 4.5);
        assert!(contrast_ratio(oklch_to_display(out), [1.0; 3]) >= 4.5);
    }
}
