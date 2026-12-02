$(document).ready(function() {

  connectToServer("wait");

  $('#btnSubmit').click(function() {
    $('#btnSubmit').disabled = true;
    $('#response').addClass('loading'); 
    connectToServer( "return" );
    $('#btnSubmit').disabled = false;
    return false;
  });

});

function connectToServer( poll ) {
  $.get("LongPolling.php",
        { inc: poll },
        function(resp) {
           $('#response').removeClass('loading').html("<pre>"+resp+"</pre>");
           connectToServer( "wait" );
        });
}

