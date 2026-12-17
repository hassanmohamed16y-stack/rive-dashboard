/**
 * R5-01: two separate customer exports. "Filtered" sends the search and tier set on screen (the server returns
 * every match); "All" sends no filter whatever is set. Nothing is exported from the list on screen; success is
 * shown only after the file was made; one export at a time.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import CustomersPage from "./CustomersPage";
import * as customersApi from "../api/customersApi";
import { ToastProvider } from "../components/Toast";
import { RoleProvider } from "../context/RoleContext";
import { signInAs, staffProfile } from "../test/session";

vi.mock("../api/customersApi");

const renderPage = () =>
  render(
    <ToastProvider>
      <RoleProvider>
        <MemoryRouter>
          <CustomersPage />
        </MemoryRouter>
      </RoleProvider>
    </ToastProvider>,
  );

const loaded = async () => {
  await waitFor(() => expect(customersApi.getCustomersList).toHaveBeenCalled());
  await waitFor(() => expect(screen.queryByText("جاري تحميل البيانات...")).not.toBeInTheDocument());
  await screen.findByTestId("export-all-group"); // shown once /auth/me confirmed the role
};

const setSearch = (value: string) =>
  fireEvent.change(screen.getByPlaceholderText("ابحث باسم العميل أو البريد الإلكتروني..."), { target: { value } });
const setTier = (value: string) =>
  fireEvent.change(screen.getByDisplayValue("كافة التصنيفات") as HTMLSelectElement, { target: { value } });

const done = (over: Partial<Awaited<ReturnType<typeof customersApi.exportAllCustomers>>> = {}) => ({
  empty: false,
  truncated: false,
  ...over,
});

describe("CustomersPage: filtered and full customer export (R5-01)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    signInAs(); // full admin
    vi.mocked(customersApi.getCustomersList).mockResolvedValue([]);
    vi.mocked(customersApi.exportFilteredCustomers).mockResolvedValue(done({ totalMatched: 3, count: 3 }));
    vi.mocked(customersApi.exportAllCustomers).mockResolvedValue(done({ totalMatched: 10, count: 10 }));
  });

  it("shows two clearly named groups, each with CSV and XLSX", async () => {
    renderPage();
    await loaded();
    const filtered = screen.getByTestId("export-filtered-group");
    const all = screen.getByTestId("export-all-group");
    expect(filtered).toHaveTextContent("العملاء حسب البحث والشريحة");
    expect(all).toHaveTextContent("كل العملاء");
    for (const id of ["export-filtered-csv", "export-filtered-xlsx", "export-all-csv", "export-all-xlsx"]) {
      expect(screen.getByTestId(id)).toBeInTheDocument();
    }
    expect(screen.getByTestId("export-all-csv").getAttribute("title")).toMatch(/لا يطبّق البحث ولا الشريحة/);
  });

  it("only someone with customers.export sees the export buttons", async () => {
    signInAs(staffProfile(["customers.view"]));
    renderPage();
    await waitFor(() => expect(customersApi.getCustomersList).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("export-all-group")).not.toBeInTheDocument();
    expect(screen.queryByTestId("export-filtered-group")).not.toBeInTheDocument();
  });

  it("with customers.export the buttons are there", async () => {
    signInAs(staffProfile(["customers.view", "customers.export"]));
    renderPage();
    await loaded();
    expect(screen.getByTestId("export-filtered-group")).toBeInTheDocument();
  });

  it("filtered export is disabled (and explains why) until a search or a tier is set", async () => {
    renderPage();
    await loaded();
    const button = screen.getByTestId("export-filtered-csv");
    expect(button).toBeDisabled();
    expect(button.getAttribute("title")).toMatch(/اكتب بحث أو اختار شريحة/);
    fireEvent.click(button);
    expect(customersApi.exportFilteredCustomers).not.toHaveBeenCalled();
    expect(screen.getByTestId("export-all-csv")).not.toBeDisabled();
  });

  it.each([
    ["search only", "kareem", "all"],
    ["tier only", "", "VIP"],
    ["search and tier", "kareem", "NEW"],
  ])("filtered export (%s) sends exactly the filters on screen, in the chosen format", async (_label, search, tier) => {
    renderPage();
    await loaded();
    if (search) setSearch(search);
    if (tier !== "all") setTier(tier);
    fireEvent.click(screen.getByTestId("export-filtered-xlsx"));
    await waitFor(() => expect(customersApi.exportFilteredCustomers).toHaveBeenCalledTimes(1));
    expect(customersApi.exportFilteredCustomers).toHaveBeenCalledWith({ search, tier }, "xlsx");
    expect(customersApi.exportAllCustomers).not.toHaveBeenCalled();
    expect(
      await screen.findByText(/تم إنشاء ملف XLSX بالعملاء المطابقين للبحث والشريحة \(3 عميل\)/),
    ).toBeInTheDocument();
  });

  it.each(["csv", "xlsx"] as const)(
    "export all (%s) sends no filter even when a search and a tier are set",
    async (format) => {
      renderPage();
      await loaded();
      setSearch("kareem");
      setTier("VIP");
      fireEvent.click(screen.getByTestId(`export-all-${format}`));
      await waitFor(() => expect(customersApi.exportAllCustomers).toHaveBeenCalledTimes(1));
      expect(customersApi.exportAllCustomers).toHaveBeenCalledWith(format);
      expect(customersApi.exportFilteredCustomers).not.toHaveBeenCalled();
      expect(await screen.findByText(/بكل العملاء \(من غير بحث أو شريحة\)/)).toBeInTheDocument();
    },
  );

  it("a filter that matches nothing says so: no success, no file claim", async () => {
    vi.mocked(customersApi.exportFilteredCustomers).mockResolvedValue(done({ empty: true, totalMatched: 0, count: 0 }));
    renderPage();
    await loaded();
    setSearch("nobody");
    fireEvent.click(screen.getByTestId("export-filtered-csv"));
    expect(await screen.findByText(/مفيش عملاء مطابقين للبحث والشريحة الحاليين/)).toBeInTheDocument();
    expect(screen.queryByText(/تم إنشاء ملف/)).not.toBeInTheDocument();
  });

  it("a file cut at the server limit is reported as incomplete, not as a plain success", async () => {
    vi.mocked(customersApi.exportAllCustomers).mockResolvedValue(
      done({ truncated: true, count: 5000, totalMatched: 7000 }),
    );
    renderPage();
    await loaded();
    fireEvent.click(screen.getByTestId("export-all-csv"));
    expect(await screen.findByText(/أول 5000 عميل من 7000/)).toBeInTheDocument();
    expect(screen.queryByText(/تم إنشاء ملف/)).not.toBeInTheDocument();
  });

  it.each(["filtered", "all"] as const)(
    "%s: a server failure is an error, with no local export and no success",
    async (scope) => {
      const fail = vi.fn().mockRejectedValue(new Error("server said no"));
      vi.mocked(customersApi.exportFilteredCustomers).mockImplementation(fail);
      vi.mocked(customersApi.exportAllCustomers).mockImplementation(fail);
      window.URL.createObjectURL = vi.fn();
      renderPage();
      await loaded();
      setSearch("x");
      fireEvent.click(screen.getByTestId(`export-${scope}-csv`));
      expect(await screen.findByText("server said no")).toBeInTheDocument();
      expect(screen.queryByText(/تم إنشاء ملف/)).not.toBeInTheDocument();
      expect(window.URL.createObjectURL).not.toHaveBeenCalled();
      // and the buttons are usable again
      await waitFor(() => expect(screen.getByTestId("export-all-csv")).not.toBeDisabled());
    },
  );

  it("a permission refusal (403) shows the server message, not a success", async () => {
    vi.mocked(customersApi.exportAllCustomers).mockRejectedValue({
      isAxiosError: true,
      message: "x",
      response: { status: 403, data: { message: "Insufficient permissions" } },
    });
    renderPage();
    await loaded();
    fireEvent.click(screen.getByTestId("export-all-csv"));
    await waitFor(() => expect(customersApi.exportAllCustomers).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByText(/تم إنشاء ملف/)).not.toBeInTheDocument());
    expect(screen.getByTestId("export-all-csv")).not.toBeDisabled();
  });

  it("one export at a time: while one runs every export button is disabled and extra clicks send nothing; success only after it ends", async () => {
    let finish!: (v: ReturnType<typeof done>) => void;
    vi.mocked(customersApi.exportAllCustomers).mockReturnValue(new Promise((r) => (finish = r)));
    renderPage();
    await loaded();
    setSearch("x");
    fireEvent.click(screen.getByTestId("export-all-csv"));
    await waitFor(() => expect(screen.getByTestId("export-all-csv")).toBeDisabled());
    for (const id of ["export-all-csv", "export-all-xlsx", "export-filtered-csv", "export-filtered-xlsx"]) {
      expect(screen.getByTestId(id)).toBeDisabled();
      fireEvent.click(screen.getByTestId(id));
    }
    expect(customersApi.exportAllCustomers).toHaveBeenCalledTimes(1);
    expect(customersApi.exportFilteredCustomers).not.toHaveBeenCalled();
    expect(screen.queryByText(/تم إنشاء ملف/)).not.toBeInTheDocument(); // still running: no success yet
    await act(async () => finish(done({ totalMatched: 4, count: 4 })));
    expect(await screen.findByText(/تم إنشاء ملف CSV بكل العملاء/)).toBeInTheDocument();
    expect(screen.getByTestId("export-all-csv")).not.toBeDisabled();
  });

  it('changing the filter after an export does not change what "all" sends', async () => {
    renderPage();
    await loaded();
    fireEvent.click(screen.getByTestId("export-all-csv"));
    await waitFor(() => expect(customersApi.exportAllCustomers).toHaveBeenCalledTimes(1));
    setTier("REGULAR");
    await waitFor(() => expect(screen.getByTestId("export-all-csv")).not.toBeDisabled());
    fireEvent.click(screen.getByTestId("export-all-csv"));
    await waitFor(() => expect(customersApi.exportAllCustomers).toHaveBeenCalledTimes(2));
    expect(vi.mocked(customersApi.exportAllCustomers).mock.calls).toEqual([["csv"], ["csv"]]);
  });
});
