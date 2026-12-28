export const byId = (id) => document.getElementById(id);
export const fail = (t) => {
  byId('cover').classList.remove('off');
  byId('msg').textContent = t;
};
