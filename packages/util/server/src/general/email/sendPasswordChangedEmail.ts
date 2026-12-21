import { translate } from "../translate";
import {
  getEmailSignatureHtml,
  getEmailSignaturePlain,
} from "./util/emailSignature";
import { sendEmail } from "./util/sendEmail";

export const sendPasswordChangedEmail = async (args: {
  toAddresses: string[];
  ccAddresses: string[];
  language: string;
}) => {
  const t = (key: string) => translate(args.language, key);

  const [subject, greeting, intro, warning, signatureHtml, signaturePlain] =
    await Promise.all([
      t("emails.passwordChanged.subject"),
      t("emails.passwordReset.greeting"),
      t("emails.passwordChanged.intro"),
      t("emails.passwordChanged.warning"),
      getEmailSignatureHtml(args.language),
      getEmailSignaturePlain(args.language),
    ]);

  const html =
    `${greeting}<br /><br />` +
    `${intro}<br /><br />` +
    `${warning}<br />` +
    signatureHtml;

  const plain =
    `${greeting}\n\n` + `${intro}\n` + `${warning}\n\n` + signaturePlain;

  await sendEmail({
    toAddresses: args.toAddresses,
    ccAddresses: args.ccAddresses,
    subject,
    html,
    plain,
  });
};
