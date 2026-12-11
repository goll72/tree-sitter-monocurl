{
  lib,
  tree-sitter,
  nodejs,
  ...
}:

tree-sitter.buildGrammar {
  language = "monocurl";
  version = "0-unstable-2026-11-09";

  src = lib.cleanSource ./.;

  doCheck = true;

  checkInputs = [
    tree-sitter
    nodejs
  ];

  meta = {
    license = lib.licenses.mit;
  };
}
