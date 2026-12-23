import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DeleteUserDialog } from "./DeleteUserDialog";

const user = { id: "u1", email: "Doc@clinic.com" };
const button = () =>
  screen.getByRole("button", { name: "Delete permanently" }) as HTMLButtonElement;
const type = (value: string) =>
  fireEvent.change(screen.getByLabelText(/to confirm/), { target: { value } });

describe("DeleteUserDialog", () => {
  it("deletes only after the exact email is typed", async () => {
    const onDelete = vi.fn(async () => {});
    const onClose = vi.fn();
    render(<DeleteUserDialog user={user} onClose={onClose} onDelete={onDelete} />);
    expect(button().disabled).toBe(true);
    type("doc@clinic");
    expect(button().disabled).toBe(true);
    fireEvent.submit(button().form!);
    expect(onDelete).not.toHaveBeenCalled();

    type("doc@clinic.com ");
    fireEvent.click(button());
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledWith("u1");
  });

  it("stays open and explains a refusal", async () => {
    const onClose = vi.fn();
    const onDelete = async () => {
      throw new Error("Suspend it instead");
    };
    render(<DeleteUserDialog user={user} onClose={onClose} onDelete={onDelete} />);
    type("doc@clinic.com");
    fireEvent.click(button());
    expect((await screen.findByRole("alert")).textContent).toBe("Suspend it instead");
    expect(onClose).not.toHaveBeenCalled();
  });
});
