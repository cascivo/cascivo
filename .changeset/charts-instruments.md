---
'@cascivo/charts': minor
---

Instrument charts. New `CompassRose`: a heading rose with a rotating card under a lubber line (or north-up with a heading pointer), degree ticks, an optional setpoint and recommended sectors, and an accessible data table. It turns 359° → 1° the short way through north. `Gauge`, `Meter` and `Bullet` take optional `recommended` ranges and a `trend` arrow; `Gauge` and `Meter` also take a `setpoint` marker. Existing props are unchanged. New pure dial helpers: `dialTicks` (thins labels that would collide), `dialPoint`, `arcStrokePath`, `shortestAngleDelta`, `unwrapAngle`, `interpolateAngle`, `normalizeDegrees`, `valueToAngle`, `toRadians`, `toDegrees`. Also new: `TrendArrow` and `formatHeading`.
