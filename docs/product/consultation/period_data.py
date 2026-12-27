"""One fixed synthetic year, July 2025 to June 2026. All durations in minutes."""
from datetime import date, datetime, time, timedelta, timezone
from itertools import groupby
from typing import NamedTuple
from zoneinfo import ZoneInfo

from scenario import NIGHTS, TIRED

PARIS = ZoneInfo("Europe/Paris")


class Day(NamedTuple):
    day: date
    offset: int | None  # Local clock minutes from 22:00 the evening before.
    sleep: int | None
    awake: int | None
    tired: bool | None

    @property
    def onset(self):
        evening = datetime.combine(self.day - timedelta(days=1), time(22), tzinfo=PARIS)
        return evening + timedelta(minutes=self.offset)

    @property
    def end(self):
        elapsed = timedelta(minutes=self.sleep + self.awake)
        return (self.onset.astimezone(timezone.utc) + elapsed).astimezone(PARIS)

    @property
    def wake(self):
        end = self.end
        assert end.date() == self.day
        return end.hour * 60 + end.minute + 120


def simulated_day(i):
    day = date(2025, 7, 1) + timedelta(days=i)
    if day.month == 6 and day.day <= 14:
        return Day(day, *(NIGHTS[day.day - 1] or (None,) * 3), TIRED.get(day.day))

    # Repeatable variations with distinct gaps in measurements and journal entries.
    tired = None if i % 5 in (1, 3) or day.month == 9 else (i * 49 % 97) < 38
    missing = i % 13 == 2 and day not in (date(2025, 10, 26), date(2026, 3, 29))
    if day.month == 4:
        missing = day.day not in (2, 18)
    if day.month == 2 or missing:
        return Day(day, None, None, None, tired)

    weekend = day.weekday() >= 5
    offset = 58 + i * 11 % 57 + 49 * weekend
    sleep = 382 + i * 17 % 65 + 30 * weekend + (11 - i // 30) * 2 - 60 * (day.month == 4)
    awake = 12 + i * 11 % 33
    return Day(day, offset, sleep, awake, tired)


DAYS = [simulated_day(i) for i in range(365)]


def window(count):
    # The original comparison covers the first two weeks of June.
    return DAYS[-30:-16] if count == 14 else DAYS[-count:]


def blocks(rows):
    if len(rows) in (14, 30):
        size = 7 if len(rows) == 14 else 5
        return [rows[i:i + size] for i in range(0, len(rows), size)]
    return [list(group) for _, group in groupby(rows, lambda x: (x.day.year, x.day.month))]


class Summary(NamedTuple):
    count: int
    sleep: int | None
    awake: int | None
    fatigue: str
    offset: int | None
    wake: int | None


def stats(rows):
    measured = [x for x in rows if x.sleep is not None]
    answers = [x.tired for x in rows if x.tired is not None]
    count = len(measured)

    def mean(values):
        return (2 * sum(values) + count) // (2 * count) if count else None

    return Summary(
        count,
        mean(x.sleep for x in measured),
        mean(x.awake for x in measured),
        f"{sum(answers)} / {len(answers)}" if answers else "—",
        mean(x.offset for x in measured),
        mean(x.wake for x in measured),
    )
