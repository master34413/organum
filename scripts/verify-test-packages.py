"""Verify both local packages byte for byte and prepare isolated update fixtures."""
from pathlib import Path
import hashlib, json, re, shutil, tempfile, zipfile

version=json.loads(Path('package.json').read_text())['version']
root=Path('release')
report={}
Path('.tmp').mkdir(exist_ok=True)
stage=Path(tempfile.mkdtemp(prefix='packages-',dir='.tmp')).resolve()
for browser,stem,tail,dist in [('chrome','organum-extension','','dist-extension'),('firefox','organum-firefox','-unsigned','dist-extension-firefox')]:
    package=root/f'{stem}-{version}{tail}.zip'
    directory=Path(dist)
    previous=root/f'{stem}-1.22.0{tail}.zip'
    with zipfile.ZipFile(package) as z:
        names=z.namelist()
        assert z.testzip() is None and len(names)==len(set(names))
        assert set(names)=={p.relative_to(directory).as_posix() for p in directory.rglob('*') if p.is_file()}
        assert {'collector.html','popup.html','background.js','manifest.json'}<=set(names)
        for name in names:
            assert '..' not in name and not name.startswith(('/','\\'))
            assert not re.search(r'(^|/)(test|fixture|profile|node_modules|\.env)|\.(pem|key|pfx|map|log|pen|sqlite|mjs)$',name,re.I),name
            data=z.read(name)
            assert data==(directory/name).read_bytes()
            assert not re.search(rb'BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY|[A-Z]:[\\/]Users[\\/]|tools\.example|organum-synthetic\.json|test-view\.js',data,re.I),name
        manifest=json.loads(z.read('manifest.json'))
        assert manifest['version']==version and manifest['manifest_version']==3
        assert not manifest.get('host_permissions') and not manifest.get('content_scripts')
        assert 'nativeMessaging' not in manifest['permissions'] and 'key' not in manifest
        assert ('browser_specific_settings' in manifest)==(browser=='firefox')
        assert ('service_worker' in manifest['background'])==(browser=='chrome')
        if browser=='firefox':
            shutil.copyfile(package,package.with_suffix('.xpi'))
        z.extractall(stage/(browser+'-new'))
    if previous.exists():
        with zipfile.ZipFile(previous) as old:
            assert all(not Path(p).is_absolute() and '..' not in Path(p).parts for p in old.namelist())
            base=json.loads(old.read('manifest.json'))
            for field in ['permissions','optional_permissions','optional_host_permissions']:
                assert manifest.get(field)==base.get(field),field
            resources=base['web_accessible_resources']
            resources[0]['resources'].insert(1,'collector.html')
            assert manifest['web_accessible_resources']==resources
            old.extractall(stage/(browser+'-old'))
    report[browser]={'file':package.name,'sha256':hashlib.sha256(package.read_bytes()).hexdigest(),'files':len(names),'version':version,'permissions':manifest['permissions'],'previous':previous.exists()}
Path('.tmp/upgrade-dir.txt').write_text(str(stage),encoding='utf8')
Path('test/patch').mkdir(exist_ok=True)
Path('test/patch/packages.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report,indent=2))
