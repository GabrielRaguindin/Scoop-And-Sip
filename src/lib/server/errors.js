// An error whose message is safe to show, with the HTTP status to send.
export const refuse = (status, message) => Object.assign(new Error(message), { status });
