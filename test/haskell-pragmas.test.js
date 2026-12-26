import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

const haskell = code => stripComments(code, 'haskell');

test('keeps pragmas at the beginning of a file exactly', () => {
  const code = '{-# LANGUAGE OverloadedStrings, GADTs #-}\n{-# LANGUAGE\n    LambdaCase\n  , TypeFamilies\n  #-}\n{-# OPTIONS_GHC -Wall -fno-warn-orphans #-}\n\nmodule Main (main) where\n';
  assert.equal(haskell(code), code);
  assert.equal(haskell(code.replaceAll('\n', '\r\n')), code.replaceAll('\n', '\r\n'));
});

test('keeps pragmas between and inside declarations', () => {
  for (const pragma of [
    '{-# INLINE f #-}', '{-# NOINLINE [1] f #-}', '{-# NOTINLINE f #-}', '{-# INLINABLE f #-}', '{-# INLINEABLE f #-}',
    '{-# SPECIALIZE f :: Int -> Int #-}', '{-# SPECIALISE INLINE f :: Int -> Int #-}', '{-# RULES "map/map" forall f g. map f . map g = map (f . g) #-}',
    '{-# DEPRECATED f "Use g" #-}', '{-# WARNING f "Slow" #-}', '{-# COMPLETE P, Q #-}', '{-# ANN module "HLint: ignore" #-}',
    '{-#MINIMAL (==) | (/=)#-}', '{-# language CPP #-}', '{-# OPTIONS_HADDOCK hide #-}', '{-# LINE 42 "Foo.vhs" #-}',
  ]) {
    const code = `f x = x\n${pragma}\ng = f\n`;
    assert.equal(haskell(code), code, pragma);
  }
  const code = 'data P = P {-# UNPACK #-} !Int\ninstance {-# OVERLAPPING #-} C [Char]\nh = {-# SCC "h" #-} f\n';
  assert.equal(haskell(code), code);
});

test('strips ordinary comments next to pragmas', () => {
  assert.equal(
    haskell('{- Licence {- nested -} -}\n{-# LANGUAGE CPP #-} -- why\nf = 1 {- one -}\n{-# INLINE f #-}{- two -}\n'),
    '\n{-# LANGUAGE CPP #-} \nf = 1 \n{-# INLINE f #-}\n',
  );
});

test('a pragma inside a comment is part of the comment', () => {
  assert.equal(haskell('{- old: {-# INLINE f #-} -}\n-- {-# INLINE f #-}\nf = 1\n'), '\n\nf = 1\n');
});

test('a comment inside a pragma is part of the pragma', () => {
  const code = '{-# LANGUAGE CPP {- for the ifdef -} , GADTs #-}\nf = 1\n';
  assert.equal(haskell(code), code);
});

test('blocks that only resemble a pragma are removed', () => {
  for (const comment of ['{-# TODO clean up #-}', '{-# INLINEX f #-}', '{-# #-}', '{-# INLINE f -}', '{- # INLINE f #-}', '{- LANGUAGE CPP -}']) {
    assert.equal(haskell(`a = 1\n${comment}\nb = 2\n`), 'a = 1\n\nb = 2\n', comment);
  }
});

test('pragma text in a string is untouched', () => {
  const code = 's = "{-# TODO #-}"\n';
  assert.equal(haskell(code), code);
});
