#! /bin/bash

cd ./test
for file in *
do
  convert -rotate 90 $file ../1/$file
done
