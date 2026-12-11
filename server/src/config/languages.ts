export type LanguageKey = string;

export interface LanguageLimits {
  cpuSeconds?: number;
  wallSeconds?: number;
  memoryKb?: number;
}

export interface LanguageCatalogEntry {
  key: LanguageKey;
  label: string;
  monacoId: string;
  judge0Match: RegExp[];
  limits?: LanguageLimits;
  starter: string;
}

export const DEFAULT_EXECUTION_LIMITS: Required<LanguageLimits> = {
  cpuSeconds: 5,
  wallSeconds: 10,
  memoryKb: 256_000,
};

const JVM_LIMITS: LanguageLimits = {
  memoryKb: 512_000,
  wallSeconds: 15,
};

export const LANGUAGE_CATALOG: readonly LanguageCatalogEntry[] = [
  {
    key: "c",
    label: "C",
    monacoId: "c",
    judge0Match: [/^C\s*\(GCC\b/i, /^C\s*\(Clang\b/i],
    starter: `#include <stdio.h>

int main(void) {
    char buf[4096];
    while (fread(buf, 1, sizeof(buf), stdin) > 0) {
        // TODO: implement
    }
    return 0;
}
`,
  },
  {
    key: "cpp",
    label: "C++",
    monacoId: "cpp",
    judge0Match: [/^C\+\+\s*\(GCC\b/i, /^C\+\+\s*\(Clang\b/i],
    starter: `#include <iostream>
#include <sstream>
#include <string>
using namespace std;

int main() {
    ostringstream ss;
    ss << cin.rdbuf();
    string input = ss.str();
    // TODO: implement
    return 0;
}
`,
  },
  {
    key: "csharp",
    label: "C#",
    monacoId: "csharp",
    judge0Match: [/^C#\s*\(/i],
    starter: `using System;

public class Program {
    public static void Main() {
        string input = Console.In.ReadToEnd();
        // TODO: implement
    }
}
`,
  },
  {
    key: "java",
    label: "Java",
    monacoId: "java",
    judge0Match: [/^Java\s*\(/i],
    limits: JVM_LIMITS,
    starter: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in).useDelimiter("\\\\A");
        String input = sc.hasNext() ? sc.next() : "";
        // TODO: implement
    }
}
`,
  },
  {
    key: "python",
    label: "Python 3",
    monacoId: "python",
    // Never match Python 2 (names containing "2." right after "Python (").
    judge0Match: [/^Python\s*\((?!2\.)/i, /^Python\s*3\b/i],
    starter: `import sys

def solve():
    data = sys.stdin.read()
    # TODO: implement

solve()
`,
  },
  {
    key: "javascript",
    label: "JavaScript",
    monacoId: "javascript",
    judge0Match: [/^JavaScript\s*\(/i],
    starter: `const input = require("fs").readFileSync(0, "utf8");
// TODO: implement
`,
  },
  {
    key: "typescript",
    label: "TypeScript",
    monacoId: "typescript",
    judge0Match: [/^TypeScript\s*\(/i],
    starter: `declare function require(name: string): { readFileSync(fd: number, enc: string): string };

const input: string = require("fs").readFileSync(0, "utf8");
// TODO: implement
`,
  },
  {
    key: "go",
    label: "Go",
    monacoId: "go",
    judge0Match: [/^Go\s*\(/i],
    starter: `package main

import (
	"io/ioutil"
	"os"
)

func main() {
	input, _ := ioutil.ReadAll(os.Stdin)
	_ = input
	// TODO: implement
}
`,
  },
  {
    key: "kotlin",
    label: "Kotlin",
    monacoId: "kotlin",
    judge0Match: [/^Kotlin\s*\(/i],
    limits: JVM_LIMITS,
    starter: `fun main() {
    val input = generateSequence(::readLine).joinToString("\\n")
    // TODO: implement
}
`,
  },
  {
    key: "swift",
    label: "Swift",
    monacoId: "swift",
    judge0Match: [/^Swift\s*\(/i],
    starter: `import Foundation

let input = String(data: FileHandle.standardInput.readDataToEndOfFile(), encoding: .utf8) ?? ""
// TODO: implement
`,
  },
  {
    key: "rust",
    label: "Rust",
    monacoId: "rust",
    judge0Match: [/^Rust\s*\(/i],
    starter: `use std::io::{self, Read};

fn main() {
    let mut input = String::new();
    let _ = io::stdin().read_to_string(&mut input);
    // TODO: implement
}
`,
  },
  {
    key: "ruby",
    label: "Ruby",
    monacoId: "ruby",
    judge0Match: [/^Ruby\s*\(/i],
    starter: `input = STDIN.read
# TODO: implement
`,
  },
  {
    key: "php",
    label: "PHP",
    monacoId: "php",
    judge0Match: [/^PHP\s*\(/i],
    starter: `<?php
$input = stream_get_contents(STDIN);
// TODO: implement
`,
  },
  {
    key: "scala",
    label: "Scala",
    monacoId: "scala",
    judge0Match: [/^Scala\s*\(/i],
    limits: JVM_LIMITS,
    starter: `object Main extends App {
  val input = scala.io.Source.stdin.mkString
  // TODO: implement
}
`,
  },
  {
    key: "elixir",
    label: "Elixir",
    monacoId: "elixir",
    judge0Match: [/^Elixir\s*\(/i],
    starter: `input = IO.read(:stdio, :all)
# TODO: implement
`,
  },
  {
    key: "erlang",
    label: "Erlang",
    monacoId: "plaintext",
    judge0Match: [/^Erlang\s*\(/i],
    starter: `read_all(Acc) ->
    case io:get_chars("", 4096) of
        eof -> lists:flatten(lists:reverse(Acc));
        Data -> read_all([Data | Acc])
    end.

main(_) ->
    _Input = read_all([]),
    % TODO: implement
    ok.
`,
  },
  {
    key: "dart",
    label: "Dart",
    monacoId: "dart",
    judge0Match: [/^Dart\s*\(/i],
    starter: `import 'dart:convert';
import 'dart:io';

Future<void> main() async {
  final input = await stdin.transform(utf8.decoder).join();
  // TODO: implement
}
`,
  },
  {
    key: "racket",
    label: "Racket",
    monacoId: "scheme",
    judge0Match: [/^Racket\s*\(/i],
    starter: `#lang racket
(define input (port->string (current-input-port)))
; TODO: implement
`,
  },
] as const;

export const LANGUAGE_KEYS = LANGUAGE_CATALOG.map((l) => l.key) as [LanguageKey, ...LanguageKey[]];

export const LANGUAGE_BY_KEY = new Map<LanguageKey, LanguageCatalogEntry>(
  LANGUAGE_CATALOG.map((l) => [l.key, l])
);

export const STARTER_TEMPLATES: Record<LanguageKey, string> = Object.fromEntries(
  LANGUAGE_CATALOG.map((l) => [l.key, l.starter])
);
