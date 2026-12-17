import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { CategoriesPage } from "./CategoriesPage";
import { ToastProvider } from "../components/Toast";
import * as categoriesApi from "../api/categoriesApi";

vi.mock("../api/categoriesApi");
vi.mock("../context/RoleContext", () => ({
  useRole: () => ({ hasPermission: () => true }),
}));

const categories = [
  { id: "c1", name: "قسم قديم", slug: "old" },
  { id: "c2", name: "فساتين", slug: "dresses" },
];

const renderPage = () =>
  render(
    <ToastProvider>
      <CategoriesPage />
    </ToastProvider>,
  );

const openDeleteFor = async (name: string) => {
  await screen.findByText(name);
  const row = screen.getByText(name).closest("tr") as HTMLElement;
  const buttons = row.querySelectorAll("button");
  fireEvent.click(buttons[buttons.length - 1]);
};

describe("CategoriesPage delete flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(categoriesApi, "getCategories").mockResolvedValue(categories);
  });

  it("deletes an empty category directly", async () => {
    const del = vi.spyOn(categoriesApi, "deleteCategory").mockResolvedValue();
    renderPage();
    await openDeleteFor("قسم قديم");

    fireEvent.click(screen.getAllByRole("button").filter((b) => b.className.includes("bg-burgundy"))[0]);

    await waitFor(() => expect(del).toHaveBeenCalledWith("c1", undefined, false));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("offers to move products when the category still has products, then deletes", async () => {
    const del = vi
      .spyOn(categoriesApi, "deleteCategory")
      .mockRejectedValueOnce(new Error("Cannot delete a category that has products"))
      .mockResolvedValueOnce();
    renderPage();
    await openDeleteFor("قسم قديم");

    fireEvent.click(screen.getAllByRole("button").filter((b) => b.className.includes("bg-burgundy"))[0]);

    const dialog = await screen.findByRole("dialog");
    const confirm = screen.getByRole("button", { name: "انقل واحذف القسم" });
    expect(confirm).toBeDisabled();

    // the category being deleted is not offered as a target
    const select = dialog.querySelector("select") as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.value)).toEqual(["", "c2"]);

    fireEvent.change(select, { target: { value: "c2" } });
    fireEvent.click(confirm);

    await waitFor(() => expect(del).toHaveBeenLastCalledWith("c1", "c2", false));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("can delete the category with all of its products after confirming", async () => {
    const del = vi
      .spyOn(categoriesApi, "deleteCategory")
      .mockRejectedValueOnce(new Error("Cannot delete a category that has products"))
      .mockResolvedValueOnce();
    renderPage();
    await openDeleteFor("قسم قديم");
    fireEvent.click(screen.getAllByRole("button").filter((b) => b.className.includes("bg-burgundy"))[0]);

    await screen.findByRole("dialog");
    const force = screen.getByRole("button", { name: "احذف القسم ومنتجاته" });
    expect(force).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(force);

    await waitFor(() => expect(del).toHaveBeenLastCalledWith("c1", undefined, true));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("offers the force option even when there is no other category", async () => {
    vi.spyOn(categoriesApi, "getCategories").mockResolvedValue([categories[0]]);
    vi.spyOn(categoriesApi, "deleteCategory").mockRejectedValueOnce(
      new Error("Cannot delete a category that has products"),
    );
    renderPage();
    await openDeleteFor("قسم قديم");
    fireEvent.click(screen.getAllByRole("button").filter((b) => b.className.includes("bg-burgundy"))[0]);

    const dialog = await screen.findByRole("dialog");
    expect(dialog.querySelector("select")).toBeNull();
    expect(screen.getByRole("button", { name: "احذف القسم ومنتجاته" })).toBeInTheDocument();
  });

  it("explains when products in the category have orders", async () => {
    vi.spyOn(categoriesApi, "deleteCategory")
      .mockRejectedValueOnce(new Error("Cannot delete a category that has products"))
      .mockRejectedValueOnce(new Error("Category products have orders"));
    renderPage();
    await openDeleteFor("قسم قديم");
    fireEvent.click(screen.getAllByRole("button").filter((b) => b.className.includes("bg-burgundy"))[0]);
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "احذف القسم ومنتجاته" }));

    expect(await screen.findByText(/عليها طلبات/)).toBeInTheDocument();
  });
});
