# Library Loans

A small town library lends books with this Python program. It keeps everything in memory and has no
dependencies outside the standard library.

    python -m unittest

## Your task

1. **Add a hold queue.** When every copy of a book is out, a reader can place a hold. Holds are served
   in the order they were placed. A returned copy is set aside for the first reader in the queue, and
   nobody else can borrow it.
2. **Fix renewals.** Readers complain that renewing early costs them days. A renewal should add 14 days
   to the current due date.
3. **Test** what you added and what you fixed.

Write down in `NOTES.md` what you decided where these rules leave room, and what you would do next.
You may use any tool you like. A smaller solution you can explain beats a larger one you cannot.

## Layout

- `loans/models.py`: the data
- `loans/desk.py`: borrowing, returning and renewing
- `tests/test_desk.py`: the existing tests
