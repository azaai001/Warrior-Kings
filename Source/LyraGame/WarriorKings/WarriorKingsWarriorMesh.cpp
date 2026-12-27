// Loads the prepared warrior mesh and texture for Asoro and the allied warriors.

#include "WarriorKings/WarriorKingsWarriorMesh.h"

#include "Engine/Texture2D.h"
#include "GameFramework/Actor.h"
#include "ImageUtils.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "ProceduralMeshComponent.h"

namespace WarriorKingsWarriorMesh
{
	struct FWarriorMeshData
	{
		TArray<FVector> Vertices;
		TArray<int32> Triangles;
		TArray<FVector> Normals;
		TArray<FVector2D> UVs;
		bool bLoaded = false;
		bool bTried = false;
	};

	static FWarriorMeshData GMesh;
	static TWeakObjectPtr<UTexture2D> GTexture;

	static FString FindRuntimeFile(const TCHAR* FileName)
	{
		const FString Relative = FString(TEXT("WarriorKings/Runtime")) / FileName;
		const TArray<FString> Roots = {
			FPaths::ProjectContentDir(),
			FPaths::ProjectDir() / TEXT("Content"),
			FPaths::LaunchDir() / TEXT("Lyra/Content"),
			FPaths::LaunchDir() / TEXT("Content")
		};

		for (const FString& Root : Roots)
		{
			const FString Candidate = Root / Relative;
			if (FPaths::FileExists(Candidate))
			{
				return Candidate;
			}
		}
		return FString();
	}

	static bool ParseIndex(const FString& Token, int32 Count, int32& OutIndex)
	{
		if (Token.IsEmpty())
		{
			return false;
		}
		const int32 Raw = FCString::Atoi(*Token);
		OutIndex = Raw < 0 ? Count + Raw : Raw - 1;
		return OutIndex >= 0 && OutIndex < Count;
	}

	static bool LoadMesh()
	{
		if (GMesh.bTried)
		{
			return GMesh.bLoaded;
		}
		GMesh.bTried = true;

		const FString Path = FindRuntimeFile(TEXT("Warrior.obj"));
		if (Path.IsEmpty())
		{
			return false;
		}

		TArray<FString> Lines;
		if (!FFileHelper::LoadFileToStringArray(Lines, *Path))
		{
			return false;
		}

		TArray<FVector> Positions;
		TArray<FVector2D> TexCoords;
		TArray<FVector> SourceNormals;

		for (const FString& Line : Lines)
		{
			if (Line.StartsWith(TEXT("v ")))
			{
				TArray<FString> Parts;
				Line.ParseIntoArrayWS(Parts);
				if (Parts.Num() >= 4)
				{
					Positions.Add(FVector(FCString::Atof(*Parts[1]), FCString::Atof(*Parts[2]), FCString::Atof(*Parts[3])));
				}
			}
			else if (Line.StartsWith(TEXT("vt ")))
			{
				TArray<FString> Parts;
				Line.ParseIntoArrayWS(Parts);
				if (Parts.Num() >= 3)
				{
					// OBJ V grows upward. Unreal texture V grows downward.
					TexCoords.Add(FVector2D(FCString::Atof(*Parts[1]), 1.0f - FCString::Atof(*Parts[2])));
				}
			}
			else if (Line.StartsWith(TEXT("vn ")))
			{
				TArray<FString> Parts;
				Line.ParseIntoArrayWS(Parts);
				if (Parts.Num() >= 4)
				{
					SourceNormals.Add(FVector(FCString::Atof(*Parts[1]), FCString::Atof(*Parts[2]), FCString::Atof(*Parts[3])));
				}
			}
			else if (Line.StartsWith(TEXT("f ")))
			{
				TArray<FString> Parts;
				Line.ParseIntoArrayWS(Parts);
				TArray<int32> CornerIds;
				for (int32 PartIndex = 1; PartIndex < Parts.Num(); ++PartIndex)
				{
					TArray<FString> Ids;
					Parts[PartIndex].ParseIntoArray(Ids, TEXT("/"), false);
					int32 PositionIndex = INDEX_NONE;
					int32 UvIndex = INDEX_NONE;
					int32 NormalIndex = INDEX_NONE;
					if (Ids.Num() < 1 || !ParseIndex(Ids[0], Positions.Num(), PositionIndex))
					{
						continue;
					}
					if (Ids.Num() > 1)
					{
						ParseIndex(Ids[1], TexCoords.Num(), UvIndex);
					}
					if (Ids.Num() > 2)
					{
						ParseIndex(Ids[2], SourceNormals.Num(), NormalIndex);
					}

					CornerIds.Add(GMesh.Vertices.Num());
					GMesh.Vertices.Add(Positions[PositionIndex]);
					GMesh.UVs.Add(TexCoords.IsValidIndex(UvIndex) ? TexCoords[UvIndex] : FVector2D::ZeroVector);
					GMesh.Normals.Add(SourceNormals.IsValidIndex(NormalIndex) ? SourceNormals[NormalIndex] : FVector::UpVector);
				}

				for (int32 Corner = 1; Corner + 1 < CornerIds.Num(); ++Corner)
				{
					GMesh.Triangles.Add(CornerIds[0]);
					GMesh.Triangles.Add(CornerIds[Corner]);
					GMesh.Triangles.Add(CornerIds[Corner + 1]);
				}
			}
		}

		GMesh.bLoaded = GMesh.Vertices.Num() >= 3 && GMesh.Triangles.Num() >= 3;
		return GMesh.bLoaded;
	}

	static UTexture2D* LoadTexture()
	{
		if (GTexture.IsValid())
		{
			return GTexture.Get();
		}

		const FString Path = FindRuntimeFile(TEXT("Warrior.png"));
		if (Path.IsEmpty())
		{
			return nullptr;
		}

		UTexture2D* Texture = FImageUtils::ImportFileAsTexture2D(Path);
		if (Texture != nullptr)
		{
			Texture->SRGB = true;
			Texture->UpdateResource();
			Texture->AddToRoot();
			GTexture = Texture;
		}
		return Texture;
	}

	static void ApplyMaterial(UProceduralMeshComponent* Mesh, AActor* Owner)
	{
		UTexture2D* Texture = LoadTexture();
		UMaterialInterface* WeaponMaterial = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Weapons/Generic/Materials/M_Weapon.M_Weapon"));
		if (Texture != nullptr && WeaponMaterial != nullptr)
		{
			if (UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(WeaponMaterial, Owner))
			{
				Mid->SetTextureParameterValue(TEXT("Albedo"), Texture);
				Mid->SetTextureParameterValue(TEXT("BaseColor"), Texture);
				Mesh->SetMaterial(0, Mid);
				return;
			}
		}

		if (UMaterialInterface* Fallback = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial")))
		{
			if (UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(Fallback, Owner))
			{
				Mid->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.28f, 0.18f, 0.12f));
				Mesh->SetMaterial(0, Mid);
			}
		}
	}

	UProceduralMeshComponent* Attach(AActor* Owner, USceneComponent* Parent, const FVector& RelativeLocation)
	{
		if (Owner == nullptr || Parent == nullptr || !LoadMesh())
		{
			return nullptr;
		}

		UProceduralMeshComponent* Mesh = NewObject<UProceduralMeshComponent>(Owner);
		Mesh->SetupAttachment(Parent);
		Mesh->SetRelativeLocation(RelativeLocation);
		Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Mesh->RegisterComponent();

		TArray<FLinearColor> Colors;
		TArray<FProcMeshTangent> Tangents;
		Colors.Init(FLinearColor::White, GMesh.Vertices.Num());
		Mesh->CreateMeshSection_LinearColor(0, GMesh.Vertices, GMesh.Triangles, GMesh.Normals, GMesh.UVs, Colors, Tangents, false);
		ApplyMaterial(Mesh, Owner);
		return Mesh;
	}
}
