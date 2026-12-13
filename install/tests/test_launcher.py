import pathlib, subprocess, tempfile, unittest
ROOT = pathlib.Path(__file__).resolve().parents[1]
URL = 'https://www.aegis.jussco.company/'
class LauncherTests(unittest.TestCase):
    def run_launcher(self, browser):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d); capture=p/'args'; stub=p/browser
            stub.write_text('#!/bin/sh\nprintf "%s\\n" "$@" > "$CAPTURE"\n'); stub.chmod(0o755)
            result=subprocess.run(['/bin/sh',str(ROOT/'linux/aegis-workspace')],env={'PATH':d,'CAPTURE':str(capture)},capture_output=True,text=True)
            self.assertEqual(result.returncode,0,result.stderr)
            return capture.read_text().splitlines()
    def test_chromium_app_window(self): self.assertEqual(self.run_launcher('chromium'),['--app='+URL])
    def test_edge_app_window(self): self.assertEqual(self.run_launcher('microsoft-edge'),['--app='+URL])
    def test_default_browser_fallback(self): self.assertEqual(self.run_launcher('xdg-open'),[URL])
    def test_missing_browser_fails(self):
        result=subprocess.run(['/bin/sh',str(ROOT/'linux/aegis-workspace')],env={'PATH':'/nonexistent'},capture_output=True,text=True)
        self.assertEqual(result.returncode,1)
        self.assertIn('browser',result.stderr)
if __name__=='__main__': unittest.main()
