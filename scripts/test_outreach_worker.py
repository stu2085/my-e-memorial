import datetime as dt
import runpy
import unittest
from pathlib import Path

worker = runpy.run_path(str(Path(__file__).with_name('outreach-worker.py')))
assess = worker['assess']
collect = worker['collect']


class WorkerTest(unittest.TestCase):
    def test_directory(self):
        pilot = runpy.run_path(str(Path(__file__).with_name('outreach-discovery.py')))
        row = ['fixture','Example Society','hospice','Albany','US-NY','US',
               'http://www.example.org/',0.95,[],['Info@example.org']]
        select = worker['select_batch']
        result, = select([row,row],'NY',pilot,set())
        self.assertEqual(result['website_url'],row[6])
        self.assertEqual(result['status'],'unverified')
        self.assertNotIn('contact_email',result)
        self.assertEqual(result['source_provenance']['unverified_role_email'],'info@example.org')
        for blocked in ('info@example.org','example.org'):
            self.assertFalse(select([row],'NY',pilot,{blocked}))
        for addresses in (None,[],['admin@example.org'],['inquiries@example.org'],['person@example.org'],['info@other.org'],
                          ['info@example.org','office@example.org']):
            self.assertFalse(select([row[:-1]+[addresses]],'NY',pilot,set()))

    def test_national_allocation(self):
        national = runpy.run_path(str(Path(__file__).with_name('outreach-national.py')))
        short = national['shortlist']
        plan = [('2026-12-14','NY',1),('2026-12-14','PA',0),('2026-12-21','PA',2)]
        rows = [[domain,domain,'hospice','City',region,'US','https://'+domain,
                 0.91,[],['info@'+domain]]
                for domain,region in [('first.org','US-NY'),('second.org','NY'),
                                      ('third.org','PA'),('fourth.org','US-PA')]]
        self.assertEqual(short(rows,plan,set(),0),[])
        picks = short(rows,plan,{'first.org'},2)
        self.assertEqual([p['domain'] for p in picks],['second.org','fourth.org'])
        self.assertEqual(picks[1]['week'],'2026-12-21')
        self.assertNotIn('@',str(picks))

    def test_permissions(self):
        row = dict(website_url='https://example.org/')
        for urls in ([],['http://example.org/'],['https://example.org.other.org/']):
            self.assertIn('reason',collect(row,urls,lambda _:self.fail('unexpected request')))
        from unittest.mock import patch
        with patch('socket.getaddrinfo',return_value=[(0,0,0,0,('127.0.0.1',443))]):
            with patch('socket.create_connection') as connect:
                self.assertEqual(collect(row,[row['website_url']])['reason'],'retry_page')
                connect.assert_not_called()

    def test_contact_page(self):
        row = dict(website_url='https://example.org/',city='Reading',state='PA',
                   organization_name='Example Society')
        pages = {'https://example.org/':'<title>Example Society</title>Reading PA<script>bad@example.org</script>',
                 'https://www.example.org/contact':'<a href="mailto:info%40example.org">Email</a>'}
        def check():
            return assess(row,{'example.org':collect(row,pages,pages.get)},set())
        self.assertEqual(check()['source'],'https://www.example.org/contact')
        pages['https://www.example.org/contact']+=' office@example.org'
        self.assertEqual(check()['reason'],'conflicting_addresses')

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
