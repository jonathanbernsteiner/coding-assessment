import unittest
from datetime import date

from loans.desk import LoanDesk
from loans.models import LoanError

TODAY = date(2026, 3, 2)


class LoanDeskTest(unittest.TestCase):
    def setUp(self) -> None:
        self.desk = LoanDesk({"Dune": 1})

    def test_borrowing_takes_a_copy(self) -> None:
        loan = self.desk.borrow("Mina", "Dune", TODAY)
        self.assertEqual(loan.due, date(2026, 3, 16))
        self.assertEqual(self.desk.available("Dune"), 0)

    def test_returning_frees_the_copy(self) -> None:
        self.desk.borrow("Mina", "Dune", TODAY)
        self.desk.give_back("Mina", "Dune")
        self.assertEqual(self.desk.available("Dune"), 1)

    def test_no_copy_left(self) -> None:
        self.desk.borrow("Mina", "Dune", TODAY)
        with self.assertRaises(LoanError):
            self.desk.borrow("Theo", "Dune", TODAY)

    def test_overdue_loans_cannot_be_renewed(self) -> None:
        self.desk.borrow("Mina", "Dune", TODAY)
        with self.assertRaises(LoanError):
            self.desk.renew("Mina", "Dune", date(2026, 3, 17))


if __name__ == "__main__":
    unittest.main()
