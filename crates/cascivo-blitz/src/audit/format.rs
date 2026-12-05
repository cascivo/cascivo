//! Compact text for a [`Report`]: the layout of `cascivo design check` (`format.ts`), built for
//! an agent's context window.

use super::{Category, Finding, Level, Report};

/// Findings printed unless the caller asks for more.
pub const DEFAULT_MAX: usize = 20;
const VALUES_MAX: usize = 8;
const SELECTOR_MAX: usize = 48;

const ORDER: [(Category, &str); 5] = [
    (Category::Mobile, "mobile"),
    (Category::A11y, "a11y"),
    (Category::Contrast, "contrast"),
    (Category::Tokens, "tokens"),
    (Category::Hierarchy, "hierarchy"),
];

fn clip(s: &str, max: usize) -> String {
    if s.chars().count() > max {
        let head: String = s.chars().take(max - 1).collect();
        format!("{head}…")
    } else {
        s.to_owned()
    }
}

fn level(l: Level) -> &'static str {
    match l {
        Level::Error => "error",
        Level::Warn => "warn",
    }
}

/// One finding as `level rule selector ×N — message → fix`.
pub fn format_finding(f: &Finding) -> String {
    let lvl = level(f.level);
    if let Some(values) = f.values.as_ref().filter(|v| !v.is_empty()) {
        let mut shown: Vec<String> = values
            .iter()
            .take(VALUES_MAX)
            .map(|v| {
                let n = if v.count > 1 {
                    format!(" ×{}", v.count)
                } else {
                    String::new()
                };
                format!("{} → {}{n}", v.value, v.fix)
            })
            .collect();
        if values.len() > VALUES_MAX {
            shown.push(format!("+{} more (--json)", values.len() - VALUES_MAX));
        }
        return format!(
            "{lvl} {} ×{} — {}: {}",
            f.rule,
            f.count,
            f.message,
            shown.join("; ")
        );
    }
    let at = f
        .selector
        .as_deref()
        .map(|s| format!(" {}", clip(s, SELECTOR_MAX)))
        .unwrap_or_default();
    let times = if f.count > 1 {
        format!(" ×{}", f.count)
    } else {
        String::new()
    };
    format!("{lvl} {}{at}{times} — {} → {}", f.rule, f.message, f.fix)
}

impl Report {
    /// Number of `error`-level findings; any makes `cascivo-blitz design check` exit 1.
    pub fn errors(&self) -> usize {
        self.findings
            .iter()
            .filter(|f| f.level == Level::Error)
            .count()
    }

    /// A score line, then one line per finding (at most `max`).
    pub fn to_text(&self, max: usize) -> String {
        let errors = self.errors();
        let warnings = self.findings.len() - errors;
        let cats: Vec<String> = ORDER
            .iter()
            .map(|(c, name)| format!("{name} {}", self.score.categories.get(*c)))
            .collect();
        let plural = |n: usize, w: &str| format!("{n} {w}{}", if n == 1 { "" } else { "s" });
        let mut lines = vec![format!(
            "score {}/100 — {} — {}, {}",
            self.score.total,
            cats.join(" · "),
            plural(errors, "error"),
            plural(warnings, "warning")
        )];
        lines.extend(self.findings.iter().take(max).map(format_finding));
        if self.findings.len() > max {
            lines.push(format!(
                "… {} more (raise --max, or --json for all)",
                self.findings.len() - max
            ));
        }
        lines.join("\n")
    }
}
