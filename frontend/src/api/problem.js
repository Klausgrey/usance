/** An expected failure with a code that lib/copy.js can put into plain words. */
export class Problem extends Error {
  constructor(code, details = {}) {
    super(code);
    this.name = 'Problem';
    this.code = code;
    Object.assign(this, details);
  }
}
