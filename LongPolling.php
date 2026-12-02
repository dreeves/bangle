<?php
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

# TODO: use board.php to do this
# bog string into html string
function toHtml($board) 
{
  $lines = preg_split("/\n/", $board, -1, PREG_SPLIT_NO_EMPTY);
  for ($i=0; $i<count($lines); $i++) {
    $b[$i] = preg_split("/\s/", $lines[$i], -1, PREG_SPLIT_NO_EMPTY);
  }
  $ret = "<table align='center'>";
  foreach ($b as $i) {
    $ret .= "<tr>";
    foreach ($i as $j) {
      $ret .= "<td><img class='bog' src=img/".rand(0,3)."/".chop($j).".png></td>";
    }
    $ret .= "</tr>";
  }
  $ret .= "</table>";
  return $ret;
}

# (over)write file with contents, locking the file while doing so.
# just barf and die if there's an error.
function update($file, $contents)
{
  $f = fopen($file, 'w');
  if(!$f) { echo "ERROR1"; exit; } # couldn't open file for writing.
  if(!flock($f, LOCK_EX)) { echo "ERROR2"; exit; } # couldn't get lock.
  fwrite($f, $contents);
  fclose($f);  # this also releases the lock.
  return $contents;
}
  
# fetch the contents of the given file.
# if the file doesn't exist, create it by calling genbog 
function fetch($file)
{
  if(file_exists($file)) {
    if(!is_readable($file)) { echo "ERROR3"; exit; }
    $x = file_get_contents($file);
  } else {
    $x = `./genbog.py`;
    update($file, $x);
  }
  return $x;
}

$b = 'board';   # file that stores the boggle board.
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
