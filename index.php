<html>
<head>
<title>Boggle</title>
  <link rel="stylesheet" type="text/css" href="style.css" />
  <script type="text/javascript" src="jquery.js"></script>
  <script type="text/javascript" src="jax.js">
  </script>
</head>

<body>
<div id="box">
  <div id="board">
    <div id="response">
      <?php require 'board.php'; echo toHtml(fetch($b)); ?>
    </div>
    <input type="button" id="btnSubmit" value="Shake Board" style="padding:0px;" />
  </div>
  <div class="spacer"></div>
  <div class="row" id="ep">
    <span class="left">
    <iframe src="http://padm.us/bog1?fullScreen=1&sidebar=0"></iframe> 
    </span>
    <span class="right" >
    <iframe src="http://padm.us/bog2?fullScreen=1&sidebar=0"></iframe> 
    </span>
  </div>
</div>

</body>
</html>
