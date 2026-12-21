import { describe, it, expect, vi, beforeEach } from "vitest";

const sendEmailMock = vi.fn();

vi.mock("./util/sendEmail", () => ({
  sendEmail: (...args: unknown[]) => sendEmailMock(...args),
}));

describe("sendPasswordChangedEmail", () => {
  beforeEach(() => {
    sendEmailMock.mockReset();
    sendEmailMock.mockResolvedValue(undefined);
  });

  it("composes the expected en-us subject, html, and plain output", async () => {
    const { sendPasswordChangedEmail } =
      await import("./sendPasswordChangedEmail");

    await sendPasswordChangedEmail({
      toAddresses: ["nobody@example.invalid"],
      ccAddresses: [],
      language: "en-us",
    });

    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    const args = sendEmailMock.mock.calls[0][0];

    expect(args.toAddresses).toEqual(["nobody@example.invalid"]);
    expect(args.subject).toBe("Your RecipeSage Password Was Reset");

    expect(args.html).toContain(
      `Hello,<br /><br />` +
        `The password for the RecipeSage account associated with this email address was just reset.<br /><br />` +
        `If you did not do this, please reply to this email right away so that we can help you.<br />`,
    );

    expect(args.plain).toContain(
      `Hello,\n\n` +
        `The password for the RecipeSage account associated with this email address was just reset.\n` +
        `If you did not do this, please reply to this email right away so that we can help you.\n\n`,
    );
  });
});
