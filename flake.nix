{
  description = "Development shell for Simple PiP Helper Chrome extension";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  };

  outputs = {
    self,
    nixpkgs,
  }: let
    inherit (nixpkgs) lib;

    manifest = builtins.fromJSON (builtins.readFile ./manifest.json);
    pname = "simple-pip-helper";

    systems = [
      "x86_64-linux"
      "aarch64-linux"
      "x86_64-darwin"
      "aarch64-darwin"
    ];

    forAllSystems = lib.genAttrs systems;

    extensionFiles =
      [
        "manifest.json"
        "content.js"
        "service_worker.js"
        (manifest.action.default_popup or "popup.html")
        "popup.js"
        "LICENSE"
        "PRIVACY.md"
        "README.md"
      ]
      ++ builtins.attrValues manifest.icons;

    mkExtensionPackage = pkgs:
      pkgs.stdenvNoCC.mkDerivation {
        inherit pname;
        version = manifest.version;

        src = ./.;
        nativeBuildInputs = [pkgs.zip];

        installPhase =
          ''
            runHook preInstall

            extensionDir="$out/share/${pname}"
            mkdir -p "$extensionDir"

          ''
          + lib.concatMapStringsSep "\n" (file: ''
            install -Dm644 "${file}" "$extensionDir/${file}"
          '')
          extensionFiles
          + ''

            mkdir -p "$out/share/chrome-extensions"
            (cd "$extensionDir" && zip -X -q -r "$out/share/chrome-extensions/${pname}-${manifest.version}.zip" .)

            runHook postInstall
          '';

        meta = {
          description = manifest.description;
          homepage = "https://github.com/chrisdone/pip-chrome-extension";
          license = lib.licenses.mit;
          platforms = lib.platforms.all;
        };
      };
  in {
    packages = forAllSystems (system: let
      pkgs = import nixpkgs {inherit system;};
      extension = mkExtensionPackage pkgs;
    in {
      inherit extension;
      default = extension;
    });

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

    homeManagerModules = rec {
      simple-pip-helper = {
        config,
        lib,
        pkgs,
        ...
      }: let
        cfg = config.programs.simple-pip-helper;
      in {
        options.programs.simple-pip-helper = {
          enable = lib.mkEnableOption "Simple PiP Helper Chrome extension";

          package = lib.mkOption {
            type = lib.types.package;
            default = self.packages.${pkgs.stdenv.hostPlatform.system}.extension;
            defaultText = lib.literalExpression "inputs.pip-chrome-extension.packages.\${pkgs.stdenv.hostPlatform.system}.extension";
            description = "Package containing the unpacked extension and release zip.";
          };

          installPath = lib.mkOption {
            type = lib.types.str;
            default = "simple-pip-helper";
            description = "Path under XDG data home where the unpacked extension is linked.";
          };
        };

        config = lib.mkIf cfg.enable {
          xdg.dataFile.${cfg.installPath}.source = "${cfg.package}/share/${pname}";
        };
      };

      default = simple-pip-helper;
    };
  };
}
