import apiClient from "./apiClient";

export type TemplateChannel = "email" | "whatsapp";

export interface MessageTemplate {
  id: string;
  key?: string;
  type?: string;
  label?: string;
  name?: string;
  channel?: TemplateChannel;
  subject?: string;
  bodyAr?: string;
  bodyEn?: string;
  body?: string;
  emailSubject?: string;
  emailBody?: string;
  whatsappTemplate?: string;
  isActive?: boolean;
  isEmailEnabled?: boolean;
  isWhatsappEnabled?: boolean;
  active?: boolean;
  placeholders?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface UpdateMessageTemplateInput {
  subject?: string;
  bodyAr?: string;
  bodyEn?: string;
  isActive?: boolean;
}

export interface GetMessageTemplatesResponse {
  templates: MessageTemplate[];
  isFallback?: boolean;
}

/**
 * جلب جميع قوالب الرسائل (GET /api/v1/message-templates)
 */
export const getMessageTemplates = async (): Promise<GetMessageTemplatesResponse> => {
  const response = await apiClient.get("/api/v1/message-templates");

  const data = response.data;
  const list = Array.isArray(data) ? data : data?.templates || data?.data || [];

  return {
    templates: list,
    isFallback: false,
  };
};

/**
 * تحديث قالب رسالة محدد حسب المعرّف (PATCH /api/v1/message-templates/:id)
 * يرسل الحقول المسموح بها فقط: subject, bodyAr, bodyEn, isActive
 */
export const updateMessageTemplate = async (
  typeOrId: string,
  input: UpdateMessageTemplateInput,
): Promise<MessageTemplate> => {
  const payload: Record<string, unknown> = {};
  if (input.subject !== undefined) payload.subject = input.subject;
  if (input.bodyAr !== undefined) payload.bodyAr = input.bodyAr;
  if (input.bodyEn !== undefined) payload.bodyEn = input.bodyEn;
  if (input.isActive !== undefined) payload.isActive = input.isActive;

  const response = await apiClient.patch(`/api/v1/message-templates/${encodeURIComponent(typeOrId)}`, payload);

  if (response.data?.template) {
    return response.data.template;
  } else if (response.data?.id || response.data?.type) {
    return response.data;
  }
  return response.data;
};

export default {
  getMessageTemplates,
  updateMessageTemplate,
};
