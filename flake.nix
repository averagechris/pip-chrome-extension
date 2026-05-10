{
  description = "Development shell for Simple PiP Helper Chrome extension";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  };

  outputs = {
    self,
    nixpkgs,
  }: let
    systems = [
      "x86_64-linux"
      "aarch64-linux"
      "x86_64-darwin"
      "aarch64-darwin"
    ];

    forAllSystems = nixpkgs.lib.genAttrs systems;
  in {
    devShells = forAllSystems (system: let
      pkgs = import nixpkgs {inherit system;};
    in {
      default = pkgs.mkShell {
        packages = with pkgs; [
          nodejs_24
          jq
          alejandra
          biome
          chromium
          playwright-test
          xvfb-run
          zip
        ];

        shellHook = ''
          echo "Simple PiP Helper dev shell"
          echo "Available checks: npm run check, npm test, jj lint"
          echo "Formatters: nix fmt, biome format"
        '';
      };
    });

    formatter = forAllSystems (system: let
      pkgs = import nixpkgs {inherit system;};
    in
      pkgs.writeShellApplication {
        name = "alejandra-quiet";
        runtimeInputs = [pkgs.alejandra];
        text = ''
          if [ "$#" -eq 0 ]; then
            set -- .
          fi

          exec alejandra --quiet "$@"
        '';
      });
  };
}
