// 共有拡張に Xcode のデバッグ用 dylib（<name>.debug.dylib・__preview.dylib）を入れない。
// Xcode 16 以降は、Release でも `xcodebuild build` ではこれを作る。拡張には不要で、成果物に残る。
// 拡張のターゲットは @bacons/apple-targets が作るので、プロジェクトの書き出しが終わってから設定を足す。
const fs = require('node:fs');
const path = require('node:path');
const { withFinalizedMod } = require('expo/config-plugins');

const EXTENSION_BUNDLE_ID_SUFFIX = '.share;';

module.exports = function withExtensionNoDebugDylib(config) {
  return withFinalizedMod(config, [
    'ios',
    (cfg) => {
      const iosDir = path.join(cfg.modRequest.projectRoot, 'ios');
      const projectDir = fs.readdirSync(iosDir).find((name) => name.endsWith('.xcodeproj'));
      if (!projectDir) throw new Error('ios/ に .xcodeproj がありません');
      const file = path.join(iosDir, projectDir, 'project.pbxproj');
      let replaced = 0;
      // 拡張の build 設定（Debug と Release）は、bundle ID が `.share` で終わる buildSettings ブロック。
      const text = fs.readFileSync(file, 'utf8').replace(/buildSettings = \{[^}]*\};/g, (block) => {
        if (!new RegExp(`PRODUCT_BUNDLE_IDENTIFIER = [^;\\n]*${EXTENSION_BUNDLE_ID_SUFFIX.replace('.', '\\.')}`).test(block)) return block;
        replaced++;
        return block.replace('buildSettings = {', 'buildSettings = {\n\t\t\t\tENABLE_DEBUG_DYLIB = NO;');
      });
      if (replaced === 0) throw new Error('共有拡張の buildSettings が見つかりません');
      fs.writeFileSync(file, text);
      return cfg;
    },
  ]);
};
