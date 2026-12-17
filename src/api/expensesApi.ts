import apiClient from "./apiClient";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

export interface SupplierSummary {
  id: string;
  name: string;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  [key: string]: unknown;
}

export interface Expense {
  id: string;
  title: string;
  category: string;
  amount: string | number;
  date: string;
  notes?: string | null;
  supplierId?: string | null;
  createdAt: string;
  updatedAt?: string;
  supplier?: SupplierSummary | null;
}

export interface ExpenseInput {
  title: string;
  category: string;
  amount: number;
  date: string;
  supplierId?: string;
  notes?: string;
}

export interface GetExpensesParams {
  page?: number;
  limit?: number;
  category?: string;
  supplierId?: string;
  startDate?: string;
  endDate?: string;
}

export interface ExpenseMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface GetExpensesResponse {
  data: Expense[];
  meta: ExpenseMeta;
}

export interface MonthlyExpenseTotal {
  year: number;
  month?: number;
  totalAmount: number;
  totalExpensesCount: number;
}

export const getExpensesEndpoint = (): string => {
  return "/api/v1/admin/expenses";
};

/**
 * جلب قائمة المصروفات
 * GET /api/v1/admin/expenses
 */
export const getExpenses = async (params: GetExpensesParams = {}): Promise<GetExpensesResponse> => {
  const endpoint = getExpensesEndpoint();
  try {
    const response = await apiClient.get(endpoint, {
      params: {
        page: params.page ?? 1,
        limit: params.limit ?? 20,
        category: params.category || undefined,
        supplierId: params.supplierId || undefined,
        startDate: params.startDate || undefined,
        endDate: params.endDate || undefined,
      },
    });

    const resData = response.data;
    const list: Expense[] = Array.isArray(resData?.data) ? resData.data : Array.isArray(resData) ? resData : [];

    const meta: ExpenseMeta = {
      page: resData?.meta?.page ?? params.page ?? 1,
      limit: resData?.meta?.limit ?? params.limit ?? 20,
      total: resData?.meta?.total ?? list.length,
      totalPages: resData?.meta?.totalPages ?? (list.length > 0 ? 1 : 0),
    };

    return {
      data: list,
      meta,
    };
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.cd0d4a11"));
    console.error("فشل جلب المصروفات:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * إضافة مصروف جديد
 * POST /api/v1/admin/expenses
 */
export const createExpense = async (input: ExpenseInput): Promise<Expense> => {
  const endpoint = getExpensesEndpoint();
  const payload = {
    title: input.title.trim(),
    category: input.category.trim(),
    amount: Number(input.amount),
    date: input.date,
    supplierId: input.supplierId ? input.supplierId.trim() : undefined,
    notes: input.notes ? input.notes.trim() : undefined,
  };

  try {
    const response = await apiClient.post(endpoint, payload);
    const created = response.data?.data || response.data;
    if (created && (created.id || created.title)) {
      return created;
    }
    throw new Error(tr("auto.c55f02e6"));
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.fe5978aa"));
    console.error("فشل إضافة المصروف:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * جلب تفاصيل مصروف واحد
 * GET /api/v1/admin/expenses/:id
 */
export const getExpenseById = async (id: string): Promise<Expense> => {
  const endpoint = `${getExpensesEndpoint()}/${encodeURIComponent(id)}`;
  try {
    const response = await apiClient.get(endpoint);
    const item = response.data?.data || response.data;
    if (item && (item.id || item.title)) {
      return item;
    }
    throw new Error(tr("auto.7e3fc027"));
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.6662c6ac"));
    console.error(`فشل جلب تفاصيل المصروف ${id}:`, logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * تحديث مصروف حالي
 * PATCH /api/v1/admin/expenses/:id
 */
export const updateExpense = async (id: string, input: Partial<ExpenseInput>): Promise<Expense> => {
  const endpoint = `${getExpensesEndpoint()}/${encodeURIComponent(id)}`;
  const payload: Record<string, unknown> = {};

  if (input.title !== undefined) payload.title = input.title.trim();
  if (input.category !== undefined) payload.category = input.category.trim();
  if (input.amount !== undefined) payload.amount = Number(input.amount);
  if (input.date !== undefined) payload.date = input.date;
  if (input.supplierId !== undefined) payload.supplierId = input.supplierId ? input.supplierId.trim() : null;
  if (input.notes !== undefined) payload.notes = input.notes ? input.notes.trim() : null;

  try {
    const response = await apiClient.patch(endpoint, payload);
    const updated = response.data?.data || response.data;
    if (updated) {
      return updated;
    }
    throw new Error(tr("auto.0026d64c"));
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.028fac0f"));
    console.error(`فشل تعديل المصروف ${id}:`, logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * حذف مصروف
 * DELETE /api/v1/admin/expenses/:id
 */
export const deleteExpense = async (id: string): Promise<Expense> => {
  const endpoint = `${getExpensesEndpoint()}/${encodeURIComponent(id)}`;
  try {
    const response = await apiClient.delete(endpoint);
    return response.data?.data || response.data;
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.0c2523c3"));
    console.error(`فشل حذف المصروف ${id}:`, logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * جلب إجمالي المصروفات الشهرية
 * GET /api/v1/admin/expenses/monthly-total
 */
export const getMonthlyExpenseTotal = async (year?: number, month?: number): Promise<MonthlyExpenseTotal> => {
  const endpoint = `${getExpensesEndpoint()}/monthly-total`;
  try {
    const response = await apiClient.get(endpoint, {
      params: {
        year: year || undefined,
        month: month || undefined,
      },
    });
    const resData = response.data?.data || response.data;
    return {
      year: resData?.year ?? (year || new Date().getFullYear()),
      month: resData?.month ?? month,
      totalAmount: Number(resData?.totalAmount ?? 0),
      totalExpensesCount: Number(resData?.totalExpensesCount ?? 0),
    };
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.7d36399f"));
    console.error("فشل جلب إجمالي المصروفات الشهرية:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

export interface ExpensesTotal {
  totalAmount: number;
  totalExpensesCount: number;
}

/**
 * مجموع كل المصروفات محسوبًا في قاعدة البيانات (P2d-16)
 * GET /api/v1/admin/expenses/total
 */
export const getExpensesTotal = async (): Promise<ExpensesTotal> => {
  const response = await apiClient.get(`${getExpensesEndpoint()}/total`);
  const resData = response.data?.data || response.data;
  return {
    totalAmount: Number(resData?.totalAmount ?? 0),
    totalExpensesCount: Number(resData?.totalExpensesCount ?? 0),
  };
};

export default {
  getExpensesTotal,
  getExpenses,
  createExpense,
  getExpenseById,
  updateExpense,
  deleteExpense,
  getMonthlyExpenseTotal,
  getExpensesEndpoint,
};
