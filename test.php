<?php
error_reporting(-1);
echo "hi";
if(file_exists('nosuchfile.txt')) {
  $x = file_get_contents('nosuchfile.txt');
} else { $x = 0; }

#echo "[", $x, "]\n";

#$last = filemtime('connx.txt');
#while(filemtime('connx.txt') == $last) {
  #echo "nochange1: " . date("F d Y H:m:s", $last) . "\n";
  #echo "nochange2: " . date("F d Y H:m:s", filemtime('connx.txt')) . "\n\n";
  #sleep(1);
  #clearstatcache();
#}
#echo "changed\n";
?>
