import datetime as dt
import runpy
import unittest
from pathlib import Path

assess = runpy.run_path(str(Path(__file__).with_name('outreach-worker.py')))['assess']


class WorkerTest(unittest.TestCase):
    def test_evidence(self):
        row = dict(website_url='https://www.example.org/', city='Reading',
                   state='PA', organization_name='Example Society')
        page = dict(url='https://example.org/contact',
                    checked=dt.datetime.now(dt.timezone.utc).date().isoformat(),
                    text='Example Society Reading PA info@example.org')
        def check(**changes):
            return assess(row, {'example.org':dict(page, **changes)}, set())['reason']
        self.assertEqual(check(), 'role_address_found')
        self.assertEqual(check(checked=''), 'refresh_source')
        self.assertEqual(check(url='https://example.org.other.org/'), 'source_mismatch')
        self.assertEqual(check(text='info@example.org'), 'review_identity')
        self.assertEqual(check(text='person@example.org'), 'review_mailbox')
        self.assertEqual(check(text=page['text']+' hello@example.org'), 'conflicting_addresses')
        for block in ['example.org','info@example.org']:
            self.assertNotIn('email',assess(row, {'example.org':page}, {block}))


if __name__ == '__main__':
    unittest.main()
