//! livo resource room spike: the `tasks` resource in one [`TaskRoom`] per tenant, plus a page
//! that shows the 409 form flow (`GET /`). Everything else is `cascivo_worker::room::route`.

use cascivo_server::Rule;
use cascivo_worker::room::{RoomConfig, Schema, route};
use worker::{Context, Env, Request, Response, Result, event};

/// What `livo generate` would emit from the TypeScript resource file.
pub const TASKS: Schema = Schema {
    fields: &[
        ("title", Rule::text().required().max_len(120)),
        ("done", Rule::checkbox()),
        ("estimate", Rule::number().min(0.0).max(40.0)),
    ],
};

pub fn schema(resource: &str) -> Option<Schema> {
    (resource == "tasks").then_some(TASKS)
}

pub const CONFIG: RoomConfig = RoomConfig { db: "DB", schema };

cascivo_worker::resource_room!(TaskRoom, CONFIG);

const PAGE: &str = include_str!("page.html");

#[event(start)]
fn start() {
    console_error_panic_hook::set_once();
}

#[event(fetch)]
async fn fetch(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    if req.path() == "/" {
        return Response::from_html(PAGE);
    }
    match route(req, &env, "ROOMS", &CONFIG).await? {
        Some(res) => Ok(res),
        None => Response::error("not found", 404),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use cascivo_worker::room::{RoomState, Write};
    use serde_json::json;

    #[test]
    fn tasks_schema_is_the_only_resource() {
        assert!(schema("tasks").is_some());
        assert!(schema("users").is_none());
        let s = RoomState::default();
        let ok = s.plan(
            &TASKS,
            Write::Put {
                id: "t1".into(),
                version: None,
                data: json!({ "title": "Ship", "estimate": 2 }),
            },
        );
        assert!(ok.is_ok());
    }
}
