// 共有拡張の言語別の表示名を、本体と同じ locales/*.json から作る（表示名の正は locales/ のみ）。
const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

const TARGET_DIR = 'targets/share';

function escapeStrings(value) {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

module.exports = function withExtensionDisplayNames(config) {
  return withDangerousMod(config, [
    'ios',
    (cfg) => {
      const root = cfg.modRequest.projectRoot;
      for (const [lang, file] of Object.entries(cfg.locales ?? {})) {
        const name = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')).CFBundleDisplayName;
        if (typeof name !== 'string' || name === '') {
          throw new Error(`${file} に CFBundleDisplayName がありません`);
        }
        const dir = path.join(root, TARGET_DIR, `${lang}.lproj`);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(
          path.join(dir, 'InfoPlist.strings'),
          `"CFBundleDisplayName" = "${escapeStrings(name)}";\n`,
        );
      }
      return cfg;
    },
  ]);
};
