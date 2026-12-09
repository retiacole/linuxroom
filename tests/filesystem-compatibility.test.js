'use strict';
const test=require('node:test'),assert=require('node:assert/strict');require('../src/shell.js');
const make=()=>new LogLabShell({'small':'one\ntwo\n','large':'x'.repeat(230),'日本語.txt':'日本語\n','dir/a':'abc','dir/sub/b':'b','empty':''});
const run=(sh,command,expected)=>{const r=sh.run(command);assert.equal(r.code,0,command+': '+r.stderr);assert.equal(r.stderr,'');assert.equal(r.stdout,expected,command);return r;};
test('directory glob preserves slashes and excludes ordinary and hidden files',()=>{const sh=make();run(sh,'ls -d */','dir/\n');run(sh,'echo dir/*/','dir/sub/\n');run(sh,"echo '*/' \\*/",'*/ */\n');run(sh,'echo nonexistent*/','nonexistent*/\n');});
test('brace expansion respects quoting, nesting, cartesian products and parameter offsets',()=>{const sh=make();for(const [command,expected] of [
 ['echo {a,b}','a b\n'],['echo {a,{b,c}}{1,2}','a1 a2 b1 b2 c1 c2\n'],['echo {01..03} {c..a}','01 02 03 c b a\n'],['echo {3..1..2}','3 1\n'],['echo {a,b}$USER','aanalyst banalyst\n'],['echo $USER{a,b}','analysta analystb\n'],['echo "{a,b}" \'{c,d}\' \\{e,f\\}','{a,b} {c,d} {e,f}\n'],['echo {solo} {}','{solo} {}\n'],['echo {large,small}','large small\n']])run(sh,command,expected);assert.equal(sh.run('echo {1..100000}').code,2);});
test('virtual environment, status, identity and C locale prefix work without host access',()=>{const sh=make();run(sh,'echo $HOME ${USER} "$PWD"','/home/analyst analyst /home/analyst\n');run(sh,'cd dir; echo $PWD $OLDPWD','/home/analyst/dir /home/analyst\n');run(sh,'false; echo $?; true; echo ${?}','1\n0\n');run(sh,"echo '$HOME' \\$USER",'$HOME $USER\n');run(sh,'whoami; id -u; id -gn','analyst\n1000\nanalyst\n');run(sh,"printf 'z\\nA\\na\\n' | LC_ALL=C sort",'A\na\nz\n');assert.equal(sh.run('LC_ALL=ja_JP.UTF-8 sort').code,2);assert.equal(sh.run('echo $UNKNOWN').code,2);});
test('cut selects GNU byte positions, including partial UTF-8 display and separated ranges',()=>{const sh=make();run(sh,'cut -c1-3 日本語.txt','日\n');run(sh,'cut -b1-3 日本語.txt','日\n');run(sh,'cut -c1-2 日本語.txt','�\n');run(sh,'cut -c1-3 --complement 日本語.txt','本語\n');run(sh,"cut -c1-3,7-9 --output-delimiter=: 日本語.txt",'日:語\n');});
test('wc aligns named files to total input byte width and piped counts to seven columns',()=>{const sh=make();run(sh,'wc large','  0   1 230 large\n');run(sh,'wc -l small large','  2 small\n  0 large\n  2 total\n');run(sh,'wc -l small','2 small\n');run(sh,'cat small | wc','      2       2       8\n');run(sh,'wc -l < small','2\n');});
test('long ls includes total, dynamic widths and simulated directory links and sizes',()=>{const sh=make(),r=sh.run('ls -l');assert.equal(r.code,0);assert.match(r.stdout,/^total 16\n/);assert.match(r.stdout,/drwxr-xr-x 3 analyst analyst 4096 .* dir\n/);assert.match(r.stdout,/-rw-r--r-- 1 analyst analyst  230 .* large\n/);assert.match(sh.run('ls -ld dir').stdout,/^drwxr-xr-x 3 analyst analyst 4096/);assert.match(sh.run('ls -l large small').stdout,/analyst 230/);assert.match(sh.run('ls -l large small').stdout,/analyst   8/);run(sh,'mkdir -p z/b/c; ls -R z','z:\nb\n\nz/b:\nc\n\nz/b/c:\n');run(sh,'ls -l z/b/c','total 0\n');});
test('ls reports a serious error for missing operands while listing any valid operands',()=>{
  const sh=make();
  for(const operand of ['missing','missing*']) {
    const result=sh.run('ls '+operand);
    assert.equal(result.code,2,operand);
    assert.match(result.stderr,/No such file or directory/);
    run(sh,'echo $?','2\n');
  }
  const partial=sh.run('ls missing small missing*');
  assert.equal(partial.code,2);
  assert.equal(partial.stdout,'small\n');
  assert.equal(partial.stderr,'ls: missing: No such file or directory\nls: missing*: No such file or directory\n');
});
test('du models block allocation separately from apparent bytes and exposes a root skeleton',()=>{const sh=make();run(sh,'du -h large empty','4.0K\tlarge\n0\tempty\n');run(sh,'du -b large','230\tlarge\n');run(sh,'du -sb dir','8196\tdir\n');run(sh,'du -sh dir','16K\tdir\n');run(sh,"stat -c '%s' dir",'4096\n');run(sh,'ls /','bin\ndev\netc\nhome\nopt\nproc\nroot\ntmp\nusr\nvar\n');});
test('seq covers ascending, descending, decimal, padded and custom-separated output with bounds',()=>{const sh=make();run(sh,'seq 3','1\n2\n3\n');run(sh,'seq 3 -1 1','3\n2\n1\n');run(sh,'seq 1 .1 1.3','1.0\n1.1\n1.2\n1.3\n');run(sh,'seq -w 8 10','08\n09\n10\n');run(sh,'seq -s, 2 2 6','2,4,6\n');run(sh,'seq 3 1','');assert.equal(sh.run('seq 1 0 10').code,2);assert.equal(sh.run('seq 100001').code,2);});
test('expansion retains quote boundaries, Unicode masks and whitespace splitting after braces',()=>{const sh=make();run(sh,'echo {1.."3"} {~,x}','{1..3} /home/analyst x\n');run(sh,"mkdir 'space '; cd 'space '; printf '<%s>\\n' $PWD",'</home/analyst/space>\n');run(sh,"printf '<%s>\\n' \"$PWD\"",'</home/analyst/space >\n');run(sh,"touch 😀a 😀b; printf '<%s>\\n' 😀*",'<😀a>\n<😀b>\n');assert.notEqual(sh.run('seq 10000000000000000 10000000000000002').code,0);});
test('cut accepts NUL field and output delimiters without reinterpreting shell syntax',()=>{const sh=new LogLabShell({input:'a\0b\0c\n',csv:'a,b,c\n'});run(sh,"cut -d '' -f2 input",'b\n');run(sh,"cut -d, -f1,3 --output-delimiter '' csv",'a\0c\n');});
