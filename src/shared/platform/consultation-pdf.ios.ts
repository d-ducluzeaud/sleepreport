import { requireOptionalNativeModule } from "expo";

export const consultationPdf = requireOptionalNativeModule<{
  share(payload: string): Promise<void>;
}>("ConsultationPdf");
