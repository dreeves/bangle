<?php
error_reporting(-1);

$b = 'board';   # file that stores the boggle board.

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

# This version from 2009/2010 isn't currently used.
function fetch2($file)
{
  if(file_exists($file)) {
    if(!is_readable($file)) { echo "ERROR3"; exit; }
    $x = file_get_contents($file);
  } else { 
    $x  = "A B C D\n";
    $x .= "E F G H\n";
    $x .= "I J K L\n";
    $x .= "M N O P\n";
  }
  $lines = preg_split("/\n/",$x,-1,PREG_SPLIT_NO_EMPTY);
  unset($x);
  for ($i=0; $i<count($lines); $i++) {
      $x[$i] = preg_split("/\s/", $lines[$i],-1,PREG_SPLIT_NO_EMPTY);
  }
  return $x;
}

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
?>
