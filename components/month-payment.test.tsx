import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MonthPayment } from "@/components/month-payment";

it("um valor combinado antigo com fração de centavo já vem arredondado", () => {
  const onPay = vi.fn(() => null);
  render(
    <MonthPayment name="Ana" month="2026-11" amount={33.333} today="2026-11-05" onPay={onPay} onCancel={vi.fn()} />,
  );
  fireEvent.click(screen.getByRole("button", { name: /^Receber/ }));
  expect(onPay).toHaveBeenCalledWith({ amount: 33.33, paidAt: "2026-11-05" });
});
