// One switch between the real server and sample data. Both files export the same
// functions, so no screen knows which one it is using. A production build always
// uses the server, and the sample file is left out of it.
export const isSample = import.meta.env.VITE_DATA === 'sample';

export const api = import.meta.env.VITE_DATA === 'sample'
  ? await import('./sample.js')
  : await import('./http.js');
