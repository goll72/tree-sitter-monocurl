{
  description = "monocurl grammar for tree-sitter";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs =
    {
      self,
      nixpkgs,
      flake-utils,
      ...
    }:
    flake-utils.lib.eachDefaultSystem (
      system:
      let
        pkgs = import nixpkgs {
          inherit system;
        };
      in
      {
        packages = {
          default = self.packages.${system}.tree-sitter-monocurl;
          tree-sitter-monocurl = pkgs.callPackage ./package.nix { };
        };

        devShells.default = pkgs.mkShell {
          packages = [
            pkgs.nodejs
            pkgs.python3

            pkgs.tree-sitter
            pkgs.editorconfig-checker

            pkgs.rustc
            pkgs.cargo

            # Formatters
            pkgs.treefmt
            pkgs.nixpkgs-fmt
            pkgs.prettier
            pkgs.rustfmt
            pkgs.clang-tools

            # LSPs
            pkgs.typescript-language-server
          ];

          # Used to install the type definition files to typecheck grammar.js
          shellHook = ''
            npm install
          '';
        };
      }
    );

}
