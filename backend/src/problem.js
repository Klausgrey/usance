/** An expected failure. The code goes to the page, which turns it into plain words. */
export class Problem extends Error {
  constructor(code, { status = 400, ...details } = {}) {
    super(code);
    this.name = 'Problem';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}
