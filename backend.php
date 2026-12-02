<?php
#$ep = "boggle";
#$epurl = "http://dtherpad.com/ep/pad/export/$ep/latest?format=txt";
#$content = file_get_contents($epurl);
#preg_match('/BEGIN_MAGIC(\[([^\[\]]+)\])?(.*)END_MAGIC/s', $content, $matches);
#$title = $matches[2];
#$content = $matches[3];

#$content = preg_replace('/MAGIC_INPUT/', $_REQUEST['expression'], $content);
#$f = fopen('magic', 'w');
#fwrite($f, $content);
#fclose($f);

#print `./backend.m`;

$board = `./genbog.py`;
$f = fopen('board', 'w');
fwrite($f, $board);
fclose($f);

print "<pre>";
print $board;
print "</pre>";

?>
