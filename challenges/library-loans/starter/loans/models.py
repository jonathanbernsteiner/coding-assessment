from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True)
class Loan:
    reader: str
    title: str
    due: date


class LoanError(Exception):
    """The desk refused a request; the message says why."""
