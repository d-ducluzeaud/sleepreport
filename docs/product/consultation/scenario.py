"""Fictional June 2026 scenario. Dates refer to the end of the sleep window."""
# (sleep onset in minutes since 22:00 Paris, asleep minutes, awake minutes)
NIGHTS = [
    (72, 420, 22), (65, 430, 20), (86, 412, 25), None,
    (102, 403, 29), (124, 452, 14), (116, 463, 16),
    (94, 389, 32), (111, 371, 39), (81, 414, 26), None,
    (115, 380, 40), (144, 433, 24), (129, 425, 31),
]
# Optional journal answer about waking tired, by morning in June.
TIRED = {1: False, 2: False, 3: True, 5: True, 6: False,
         8: True, 9: True, 10: False, 12: True, 14: True}
