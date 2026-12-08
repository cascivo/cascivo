//! Parser diagnostics.

use std::fmt;

/// One problem in `.cv` source. Columns count chars, 1-based.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Diagnostic {
    /// 1-based source line.
    pub line: u32,
    /// 1-based column, counted in chars.
    pub col: u32,
    /// Human-readable problem description.
    pub msg: String,
}

impl Diagnostic {
    pub(crate) fn new(line: u32, col: u32, msg: impl Into<String>) -> Self {
        Self {
            line,
            col,
            msg: msg.into(),
        }
    }
}

impl Diagnostic {
    /// `name:line:col: msg` followed by the source line and a caret under the column, the way
    /// compilers print it. Tabs in the echoed line stay tabs so the caret lines up. A line
    /// outside `src` (or a directive-less empty source) prints the header alone.
    #[must_use]
    pub fn render(&self, name: &str, src: &str) -> String {
        let head = format!("{name}:{self}");
        let Some(text) = src.lines().nth((self.line as usize).saturating_sub(1)) else {
            return head;
        };
        let gutter = self.line.to_string();
        let pad = " ".repeat(gutter.len());
        let lead: String = text
            .chars()
            .take((self.col as usize).saturating_sub(1))
            .map(|c| if c == '\t' { '\t' } else { ' ' })
            .collect();
        format!("{head}\n{pad} |\n{gutter} | {text}\n{pad} | {lead}^")
    }
}

impl fmt::Display for Diagnostic {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}:{}: {}", self.line, self.col, self.msg)
    }
}

impl std::error::Error for Diagnostic {}
