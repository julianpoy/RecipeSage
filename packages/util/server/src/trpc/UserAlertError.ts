export class UserAlertError extends Error {
  constructor(
    readonly header: string,
    message: string,
  ) {
    super(message);
  }
}
