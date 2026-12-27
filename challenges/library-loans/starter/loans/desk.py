from datetime import date, timedelta

from loans.models import Loan, LoanError

LOAN_PERIOD = timedelta(days=14)


class LoanDesk:
    def __init__(self, copies: dict[str, int]) -> None:
        self._available = dict(copies)
        self._loans: dict[tuple[str, str], Loan] = {}

    def available(self, title: str) -> int:
        return self._available.get(title, 0)

    def borrow(self, reader: str, title: str, today: date) -> Loan:
        if (reader, title) in self._loans:
            raise LoanError(f"{reader} already has {title}")
        if self.available(title) == 0:
            raise LoanError(f"No copy of {title} is available")
        loan = Loan(reader, title, today + LOAN_PERIOD)
        self._available[title] -= 1
        self._loans[(reader, title)] = loan
        return loan

    def give_back(self, reader: str, title: str) -> None:
        self._find(reader, title)
        del self._loans[(reader, title)]
        self._available[title] += 1

    def renew(self, reader: str, title: str, today: date) -> Loan:
        loan = self._find(reader, title)
        if today > loan.due:
            raise LoanError(f"{title} is overdue")
        renewed = Loan(reader, title, today + LOAN_PERIOD)
        self._loans[(reader, title)] = renewed
        return renewed

    def _find(self, reader: str, title: str) -> Loan:
        loan = self._loans.get((reader, title))
        if loan is None:
            raise LoanError(f"{reader} does not have {title}")
        return loan
