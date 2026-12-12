//! Grapheme-cluster helpers shared by `input` and `textarea`.
//!
//! Positions stay in `char`s (the public cursor unit); a cluster is a run of chars that one
//! key press moves over or deletes (`e` + combining accent, a ZWJ emoji, a flag).

use unicode_segmentation::UnicodeSegmentation;

use crate::node::str_width;

/// Char offsets where each cluster starts, with `chars.len()` last. `[0]` for empty text.
pub(super) fn bounds(chars: &[char]) -> Vec<usize> {
    let s: String = chars.iter().collect();
    let mut out = Vec::new();
    let mut n = 0;
    for g in s.graphemes(true) {
        out.push(n);
        n += g.chars().count();
    }
    out.push(n);
    out
}

/// The greatest boundary strictly before `pos` (0 at the start).
pub(super) fn prev(b: &[usize], pos: usize) -> usize {
    b.iter().rev().find(|&&x| x < pos).copied().unwrap_or(0)
}

/// The smallest boundary strictly after `pos` (the end when none).
pub(super) fn next(b: &[usize], pos: usize) -> usize {
    b.iter()
        .find(|&&x| x > pos)
        .copied()
        .unwrap_or_else(|| b.last().copied().unwrap_or(0))
}

/// `pos` moved back to the cluster start it sits inside.
pub(super) fn snap(b: &[usize], pos: usize) -> usize {
    b.iter().rev().find(|&&x| x <= pos).copied().unwrap_or(0)
}

/// Display width of a char slice (a cluster counts as the terminal draws it).
pub(super) fn width(chars: &[char]) -> usize {
    let s: String = chars.iter().collect();
    str_width(&s)
}

/// How many leading chars of `ins` to keep so `fits(kept)` holds, cut on a cluster boundary.
/// `fits` must be monotone (a longer prefix never fits when a shorter one does not).
pub(super) fn clip(ins: &[char], fits: impl Fn(usize) -> bool) -> usize {
    let b = bounds(ins);
    let (mut lo, mut hi) = (0, b.len() - 1);
    while lo < hi {
        let mid = (lo + hi).div_ceil(2);
        if fits(b[mid]) {
            lo = mid;
        } else {
            hi = mid - 1;
        }
    }
    b[lo]
}

#[derive(PartialEq, Clone, Copy)]
enum Class {
    Space,
    Word,
    Other,
}

fn class(c: char) -> Class {
    if c.is_whitespace() {
        Class::Space
    } else if c.is_alphanumeric() || c == '_' {
        Class::Word
    } else {
        Class::Other
    }
}

/// Start of the word before `pos`: skips spaces/newlines, then one run of the same class.
pub(super) fn word_prev(chars: &[char], b: &[usize], pos: usize) -> usize {
    let mut p = snap(b, pos);
    while p > 0 && class(chars[prev(b, p)]) == Class::Space {
        p = prev(b, p);
    }
    if p > 0 {
        let c = class(chars[prev(b, p)]);
        while p > 0 && class(chars[prev(b, p)]) == c {
            p = prev(b, p);
        }
    }
    p
}

/// End of the word after `pos`: skips spaces/newlines, then one run of the same class.
pub(super) fn word_next(chars: &[char], b: &[usize], pos: usize) -> usize {
    let end = b.last().copied().unwrap_or(0);
    let mut p = snap(b, pos);
    while p < end && class(chars[p]) == Class::Space {
        p = next(b, p);
    }
    if p < end {
        let c = class(chars[p]);
        while p < end && class(chars[p]) == c {
            p = next(b, p);
        }
    }
    p
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cs(s: &str) -> Vec<char> {
        s.chars().collect()
    }

    #[test]
    fn clusters_keep_accents_and_zwj_together() {
        let t = cs("ae\u{301}👨‍👩‍👧x");
        let b = bounds(&t);
        assert_eq!(b, vec![0, 1, 3, 8, 9]);
        assert_eq!(prev(&b, 3), 1);
        assert_eq!(next(&b, 3), 8);
        assert_eq!(snap(&b, 2), 1);
        assert_eq!(bounds(&[]), vec![0]);
    }

    #[test]
    fn words_skip_space_then_a_class_run() {
        let t = cs("foo  bar.baz");
        let b = bounds(&t);
        assert_eq!(word_prev(&t, &b, 12), 9);
        assert_eq!(word_prev(&t, &b, 9), 8);
        assert_eq!(word_prev(&t, &b, 7), 5);
        assert_eq!(word_next(&t, &b, 0), 3);
        assert_eq!(word_next(&t, &b, 3), 8);
        assert_eq!(word_next(&t, &b, 12), 12);
    }
}
