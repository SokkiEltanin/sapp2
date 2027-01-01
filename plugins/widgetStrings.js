const fs = require('fs');
const path = require('path');
// Nazwa i opis widżetu na liście widżetów telefonu, po polsku i angielsku (2027-01-01). Decyduje język telefonu, nie appki.
module.exports = function writeWidgetStrings(resDir, key, pl, en) {
  for (const [dir, [label, description]] of [['values', pl], ['values-en', en]]) {
    fs.mkdirSync(path.join(resDir, dir), { recursive: true });
    fs.writeFileSync(path.join(resDir, dir, `${key}_widget_strings.xml`),
      `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <string name="${key}_widget_label">${label}</string>\n    <string name="${key}_widget_description">${description}</string>\n</resources>\n`, 'utf8');
  }
};
