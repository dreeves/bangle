#!/usr/bin/env /usr/local/bin/mash

contents = Import["magic", "Text"];
If[!SyntaxQ[contents],
  sln = SyntaxLength[contents];
  prn["SYNTAX ERROR: ... ",
    StringTake[contents, {Max[1,sln-20],Min[StringLength[contents],sln+20]}],
    " ..."];
,
  eval@contents   (* eval the stuff between the magic strings on etherpad *) 
];

(* prn[OUTPUT]; *)  (* letting it print itsdamnself *)
