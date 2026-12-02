<?php
require 'board.php';

# log $info (appending to file)
function lplog($contents)
{
  $f = fopen("LP.log", 'a');
  if(!$f) { echo "ERROR1"; exit; } # couldn't open file for writing.
  #if(!flock($f, LOCK_EX)) { echo "ERROR2"; exit; } # couldn't get lock.
  fwrite($f, $contents);
  fclose($f);  # this also releases the lock.
  #return $contents;
}

$pid = getmypid();
lplog("Begin process PID:".$pid."\n");

if ( $_GET['inc'] == "wait" ) { #reconnecting for poll
  $last = filemtime($b);
  do {  # wait until some other instance causes $b to change...
    sleep(1);
    clearstatcache(); # otherwise filemtime() results are cached!
  } while(filemtime($b) == $last);
  echo toHtml(fetch($b));
} else { # want a new board right now
  echo toHtml(update($b,`./genbog.py`));
}

lplog("End process PID:".$pid."\n");
?>
