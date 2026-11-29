"""Regression checks for the APK web-payload link verifier."""
import json
import tempfile
import unittest
import zipfile
from pathlib import Path

from verify_web import verify


class WebVerifierTest(unittest.TestCase):
    def check_payload(self, source):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            web = root / 'web'
            (web / 'js').mkdir(parents=True)
            (web / 'library').mkdir()
            (web / 'assets').mkdir()
            (web / 'js/main.js').write_text(source)
            (web / 'js/runtime.js').write_text('export const ready = true;')
            for p in ('library/sources.json', 'assets/LICENSES.json'):
                (web / p).write_text(json.dumps({'files': []}))
            apk = root / 'app.apk'
            with zipfile.ZipFile(apk, 'w') as z:
                for p in web.rglob('*'):
                    if p.is_file():
                        z.write(p, 'assets/atlas/' + p.relative_to(web).as_posix())
            return verify(apk, web)

    def test_jsdoc_is_not_a_runtime_import(self):
        result = self.check_payload("/** @import { X } from '../src/types.js' */\nimport { ready } from './runtime.js';")
        self.assertEqual(result['local_links_checked'], 1)

    def test_missing_runtime_import_is_rejected(self):
        with self.assertRaisesRegex(ValueError, 'Broken local link'):
            self.check_payload("import { nope } from './missing.js';")


if __name__ == '__main__':
    unittest.main()
